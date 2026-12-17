package expo.modules.mediapipebridge

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.ByteBufferExtractor
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.audio.audiotranscriber.AudioTranscriber
import com.google.mediapipe.tasks.audio.texttospeech.SynthesisOptions
import com.google.mediapipe.tasks.audio.texttospeech.TextToSpeech
import com.google.mediapipe.tasks.audio.texttospeech.TextToSpeechOptions
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.text.textembedder.TextEmbedder
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.facedetector.FaceDetector
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetector
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * B13 benchmark bridge to MediaPipe Tasks (tasks-vision / tasks-audio / tasks-text 1.2.2).
 *
 * Every create* call returns `loadMs` and every run* call `inferenceMs`, both measured here with System.nanoTime()
 * (monotonic) around exactly one MediaPipe call (task creation / detect / segment / transcribe / synthesize; for text
 * embeddings the sum over the embed() calls of a batch, one call per text). File I/O
 * (JPEG decode + ROI crop, WAV parse, WAV write) and result marshalling are timed separately (`decodeMs`, `postMs`)
 * and are NOT part of inferenceMs. All calls are AsyncFunctions (Expo runs them off the JS thread).
 */
class MediapipeBridgeModule : Module() {
  private val handles = ConcurrentHashMap<Int, Any>()
  private val nextId = AtomicInteger(1)

  private fun ms(t0: Long) = (System.nanoTime() - t0) / 1e6

  private fun delegateOf(name: String): Delegate = when (name.lowercase()) {
    "gpu" -> Delegate.GPU
    "npu" -> Delegate.NPU
    "cpu", "default", "" -> Delegate.CPU
    else -> throw IllegalArgumentException("unknown delegate '$name' (cpu | gpu | npu)")
  }

  private fun baseOptions(modelPath: String, delegate: String): BaseOptions {
    if (!File(modelPath).exists()) throw IllegalArgumentException("model file not found: $modelPath")
    return BaseOptions.builder().setModelAssetPath(modelPath).setDelegate(delegateOf(delegate)).build()
  }

  /**
   * EmbeddingGemma prompt format: MediaPipe renders "task: <name> | query: <text>" for the QUERY role and
   * "title: <title or none> | text: <text>" for DOCUMENT. task "none" = embed(text) without a format context.
   */
  private fun textFormatContext(task: String, role: String): TextEmbedder.TextFormatContext? {
    val type = when (task.lowercase()) {
      "none", "" -> return null
      "semantic-similarity" -> TextEmbedder.EmbeddingType.SEMANTIC_SIMILARITY
      "retrieval-query" -> TextEmbedder.EmbeddingType.RETRIEVAL_QUERY
      "retrieval-document" -> TextEmbedder.EmbeddingType.RETRIEVAL_DOCUMENT
      else -> throw IllegalArgumentException("unknown embedding task '$task' (none | semantic-similarity | retrieval-query | retrieval-document)")
    }
    val r = when (role.lowercase()) {
      "query" -> TextEmbedder.TextRole.QUERY
      "document" -> TextEmbedder.TextRole.DOCUMENT
      else -> throw IllegalArgumentException("unknown text role '$role' (query | document)")
    }
    return TextEmbedder.TextFormatContext.builder().setTaskType(type).setRole(r).build()
  }

  private fun put(obj: Any): Int = nextId.getAndIncrement().also { handles[it] = obj }

  private fun cacheDir(sub: String): String {
    val ctx = appContext.reactContext ?: throw IllegalStateException("no react context")
    return File(ctx.cacheDir, sub).apply { mkdirs() }.absolutePath
  }

  /** Decodes a JPEG/PNG file as ARGB_8888 and crops an optional normalised ROI [x1,y1,x2,y2]. */
  private fun loadImage(path: String, roi: List<Double>?): Bitmap {
    val opts = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 }
    val full = BitmapFactory.decodeFile(path.removePrefix("file://"), opts) ?: throw IllegalArgumentException("cannot decode image $path")
    if (roi == null || roi.size != 4) return full
    val x1 = (roi[0] * full.width).toInt().coerceIn(0, full.width - 1)
    val y1 = (roi[1] * full.height).toInt().coerceIn(0, full.height - 1)
    val x2 = (roi[2] * full.width).toInt().coerceIn(x1 + 1, full.width)
    val y2 = (roi[3] * full.height).toInt().coerceIn(y1 + 1, full.height)
    return Bitmap.createBitmap(full, x1, y1, x2 - x1, y2 - y1)
  }

  /** Reads a mono PCM16 (or float32) WAV into float samples in [-1, 1]. */
  private fun readWav(path: String): Pair<FloatArray, Int> {
    val bytes = File(path.removePrefix("file://")).readBytes()
    val bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    var pos = 12
    var rate = 0; var channels = 1; var bits = 16; var format = 1
    while (pos + 8 <= bytes.size) {
      val id = String(bytes, pos, 4, Charsets.US_ASCII)
      val size = bb.getInt(pos + 4)
      val body = pos + 8
      if (id == "fmt ") {
        format = bb.getShort(body).toInt(); channels = bb.getShort(body + 2).toInt(); rate = bb.getInt(body + 4); bits = bb.getShort(body + 14).toInt()
      } else if (id == "data") {
        val frames = size / (bits / 8) / channels
        val out = FloatArray(frames)
        for (i in 0 until frames) {
          val off = body + i * channels * (bits / 8)
          out[i] = if (format == 3 && bits == 32) bb.getFloat(off) else bb.getShort(off) / 32768f
        }
        return Pair(out, rate)
      }
      pos = body + size + (size and 1)
    }
    throw IllegalArgumentException("no data chunk in $path")
  }

  private fun writeWav(path: String, samples: FloatArray, rate: Int) {
    val data = ByteBuffer.allocate(44 + samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
    data.put("RIFF".toByteArray()); data.putInt(36 + samples.size * 2); data.put("WAVE".toByteArray())
    data.put("fmt ".toByteArray()); data.putInt(16); data.putShort(1); data.putShort(1); data.putInt(rate); data.putInt(rate * 2); data.putShort(2); data.putShort(16)
    data.put("data".toByteArray()); data.putInt(samples.size * 2)
    for (s in samples) data.putShort((s.coerceIn(-1f, 1f) * 32767f).toInt().toShort())
    File(path).parentFile?.mkdirs()
    FileOutputStream(path).use { it.write(data.array()) }
  }

  /** Copies the float32 confidence mask out of an MPImage (works for CPU and GPU-backed masks). */
  private fun maskFloats(img: MPImage): FloatArray {
    val buf = ByteBufferExtractor.extract(img).order(ByteOrder.nativeOrder())
    buf.rewind()
    val fb = buf.asFloatBuffer()
    return FloatArray(fb.remaining()).also { fb.get(it) }
  }

  override fun definition() = ModuleDefinition {
    Name("MediapipeBridge")

    Constants(
      "mediapipeVersion" to BuildConfig.MEDIAPIPE_VERSION,
      "platform" to "android",
      "abi" to (Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"),
    )

    // ---------------- vision ----------------

    AsyncFunction("createVision") { task: String, modelPath: String, delegate: String ->
      val base = baseOptions(modelPath, delegate)
      val t0 = System.nanoTime()
      val obj: Any = when (task) {
        "face" -> FaceDetector.createFromOptions(appContext.reactContext!!,
          FaceDetector.FaceDetectorOptions.builder().setBaseOptions(base).setRunningMode(RunningMode.IMAGE).build())
        "facemesh" -> FaceLandmarker.createFromOptions(appContext.reactContext!!,
          FaceLandmarker.FaceLandmarkerOptions.builder().setBaseOptions(base).setRunningMode(RunningMode.IMAGE)
            .setNumFaces(1).setOutputFaceBlendshapes(false).setOutputFacialTransformationMatrixes(false).build())
        "segment" -> ImageSegmenter.createFromOptions(appContext.reactContext!!,
          ImageSegmenter.ImageSegmenterOptions.builder().setBaseOptions(base).setRunningMode(RunningMode.IMAGE)
            .setOutputConfidenceMasks(true).setOutputCategoryMask(true).build())
        else -> throw IllegalArgumentException("unknown vision task '$task'")
      }
      val loadMs = ms(t0)
      val labels = if (obj is ImageSegmenter) obj.labels else emptyList<String>()
      mapOf("handle" to put(obj), "loadMs" to loadMs, "delegate" to delegateOf(delegate).name.lowercase(), "labels" to labels)
    }

    // ObjectDetector (2026-12-14). scoreThreshold and maxResults are creation options of the task; maxResults <= 0 keeps
    // the task default (all results). Runs through runVision like the other vision tasks.
    AsyncFunction("createObjectDetector") { modelPath: String, delegate: String, scoreThreshold: Double, maxResults: Int ->
      val base = baseOptions(modelPath, delegate)
      val t0 = System.nanoTime()
      val builder = ObjectDetector.ObjectDetectorOptions.builder().setBaseOptions(base).setRunningMode(RunningMode.IMAGE)
        .setScoreThreshold(scoreThreshold.toFloat())
      if (maxResults > 0) builder.setMaxResults(maxResults)
      val obj = ObjectDetector.createFromOptions(appContext.reactContext!!, builder.build())
      val loadMs = ms(t0)
      mapOf("handle" to put(obj), "loadMs" to loadMs, "delegate" to delegateOf(delegate).name.lowercase(), "labels" to emptyList<String>())
    }

    AsyncFunction("runVision") { handle: Int, imagePath: String, roi: List<Double>? ->
      val obj = handles[handle] ?: throw IllegalArgumentException("no vision task with handle $handle")
      val td = System.nanoTime()
      val bmp = loadImage(imagePath, roi)
      val mpImage = BitmapImageBuilder(bmp).build()
      val decodeMs = ms(td)
      val w = bmp.width.toDouble(); val h = bmp.height.toDouble()
      var inferenceMs: Double
      val tp: Long
      val out: Map<String, Any?> = when (obj) {
        is FaceDetector -> {
          val t0 = System.nanoTime(); val r = obj.detect(mpImage); inferenceMs = ms(t0); tp = System.nanoTime()
          mapOf("faces" to r.detections().map { d ->
            val b = d.boundingBox()
            mapOf(
              "score" to (d.categories().firstOrNull()?.score()?.toDouble() ?: -1.0),
              "box" to listOf(b.left / w, b.top / h, b.right / w, b.bottom / h),
              "landmarks" to d.keypoints().orElse(emptyList()).mapIndexed { i, k ->
                mapOf("name" to (k.label().orElse(null) ?: i.toString()), "x" to k.x().toDouble(), "y" to k.y().toDouble(), "score" to k.score().orElse(null)?.toDouble())
              },
            )
          })
        }
        is ObjectDetector -> {
          val t0 = System.nanoTime(); val r = obj.detect(mpImage); inferenceMs = ms(t0); tp = System.nanoTime()
          mapOf("detections" to r.detections().map { d ->
            val b = d.boundingBox()
            val c = d.categories().firstOrNull()
            mapOf(
              "label" to (c?.categoryName() ?: ""),
              "index" to (c?.index() ?: -1),
              "score" to (c?.score()?.toDouble() ?: -1.0),
              "box" to listOf(b.left / w, b.top / h, b.right / w, b.bottom / h),
            )
          })
        }
        is FaceLandmarker -> {
          val t0 = System.nanoTime(); val r = obj.detect(mpImage); inferenceMs = ms(t0); tp = System.nanoTime()
          mapOf("faces" to r.faceLandmarks().map { lms ->
            val xs = lms.map { it.x().toDouble() }; val ys = lms.map { it.y().toDouble() }
            mapOf(
              "score" to -1.0,
              "box" to listOf(xs.minOrNull() ?: 0.0, ys.minOrNull() ?: 0.0, xs.maxOrNull() ?: 0.0, ys.maxOrNull() ?: 0.0),
              "landmarks" to lms.mapIndexed { i, l -> mapOf("name" to i.toString(), "x" to l.x().toDouble(), "y" to l.y().toDouble(), "z" to l.z().toDouble()) },
            )
          })
        }
        is ImageSegmenter -> {
          val t0 = System.nanoTime(); val r = obj.segment(mpImage); inferenceMs = ms(t0); tp = System.nanoTime()
          val masks = r.confidenceMasks().orElse(emptyList())
          val person = masks.lastOrNull()
          var fraction = -1.0; var mw = 0; var mh = 0; var mean = 0.0
          if (person != null) {
            mw = person.width; mh = person.height
            val f = maskFloats(person)
            var n = 0; var sum = 0.0
            for (v in f) { if (v >= 0.5f) n++; sum += v }
            fraction = n.toDouble() / f.size; mean = sum / f.size
          }
          var catFraction: Double? = null
          r.categoryMask().orElse(null)?.let { cm ->
            val b = ByteBufferExtractor.extract(cm); b.rewind()
            var nz = 0; val total = b.remaining()
            while (b.hasRemaining()) if (b.get().toInt() != 0) nz++
            catFraction = nz.toDouble() / total
          }
          mapOf("masks" to masks.size, "maskWidth" to mw, "maskHeight" to mh, "personFraction" to fraction, "meanConfidence" to mean,
            "categoryMaskNonZeroFraction" to catFraction)
        }
        else -> throw IllegalStateException("handle $handle is not a vision task")
      }
      mapOf("inferenceMs" to inferenceMs, "decodeMs" to decodeMs, "postMs" to ms(tp), "width" to bmp.width, "height" to bmp.height, "result" to out)
    }

    // ---------------- audio: speech-to-text ----------------

    AsyncFunction("createTranscriber") { modelPath: String, delegate: String, prewarm: Boolean ->
      val base = baseOptions(modelPath, delegate)
      val opts = AudioTranscriber.AudioTranscriberOptions.builder().setBaseOptions(base).setSampleRateHz(16000)
        .setCacheDir(cacheDir("mediapipe-asr")).build()
      val t0 = System.nanoTime()
      val tr = AudioTranscriber.createFromOptions(appContext.reactContext!!, opts)
      val createMs = ms(t0)
      var prewarmMs: Double? = null
      if (prewarm) { val t1 = System.nanoTime(); tr.prewarm(); prewarmMs = ms(t1) }
      mapOf("handle" to put(tr), "loadMs" to (createMs + (prewarmMs ?: 0.0)), "createMs" to createMs, "prewarmMs" to prewarmMs,
        "delegate" to delegateOf(delegate).name.lowercase())
    }

    AsyncFunction("transcribe") { handle: Int, wavPath: String ->
      val tr = handles[handle] as? AudioTranscriber ?: throw IllegalArgumentException("no transcriber with handle $handle")
      val td = System.nanoTime()
      val (samples, rate) = readWav(wavPath)
      val decodeMs = ms(td)
      if (rate != 16000) throw IllegalArgumentException("expected a 16 kHz WAV, got $rate Hz")
      val t0 = System.nanoTime()
      val r = tr.transcribe(samples, true)
      val inferenceMs = ms(t0)
      mapOf(
        "inferenceMs" to inferenceMs, "decodeMs" to decodeMs, "text" to r.getText(), "audioDurationMs" to samples.size * 1000.0 / rate,
        "segments" to r.segments().map { s -> mapOf("text" to s.transcript(), "isFinal" to s.isFinal(), "fromMs" to s.fromTimestampMs().toDouble(), "toMs" to s.toTimestampMs().toDouble()) },
      )
    }

    // ---------------- audio: text-to-speech ----------------

    AsyncFunction("createTts") { modelPath: String, delegate: String, voiceId: String ->
      val base = baseOptions(modelPath, delegate)
      val opts = TextToSpeechOptions(baseOptions = base, defaultVoiceId = voiceId, cacheDirectory = cacheDir("mediapipe-tts"))
      val t0 = System.nanoTime()
      val tts = TextToSpeech.create(opts)
      val loadMs = ms(t0)
      val voices = try { tts.listVoices().map { it.voiceId } } catch (e: Exception) { listOf("listVoices failed: ${e.message}") }
      mapOf("handle" to put(tts), "loadMs" to loadMs, "delegate" to delegateOf(delegate).name.lowercase(), "voices" to voices)
    }

    AsyncFunction("synthesize") { handle: Int, text: String, voiceId: String, outPath: String ->
      val tts = handles[handle] as? TextToSpeech ?: throw IllegalArgumentException("no TTS with handle $handle")
      val t0 = System.nanoTime()
      val r = tts.synthesize(text, SynthesisOptions(voiceId, null))
      val inferenceMs = ms(t0)
      val tw = System.nanoTime()
      writeWav(outPath, r.samples, r.sampleRateHz)
      var peak = 0f; var sq = 0.0
      for (s in r.samples) { val a = kotlin.math.abs(s); if (a > peak) peak = a; sq += s * s }
      mapOf(
        "inferenceMs" to inferenceMs, "writeMs" to ms(tw), "wavPath" to outPath, "sampleRate" to r.sampleRateHz, "samples" to r.samples.size,
        "audioDurationMs" to r.samples.size * 1000.0 / r.sampleRateHz, "peak" to peak.toDouble(), "rms" to Math.sqrt(sq / maxOf(1, r.samples.size)),
        "words" to r.wordTimestamps.size,
      )
    }

    // ---------------- text: embeddings ----------------

    AsyncFunction("createTextEmbedder") { modelPath: String, delegate: String, l2Normalize: Boolean ->
      val base = baseOptions(modelPath, delegate)
      val opts = TextEmbedder.TextEmbedderOptions.builder().setBaseOptions(base).setL2Normalize(l2Normalize).build()
      val t0 = System.nanoTime()
      val e = TextEmbedder.createFromOptions(appContext.reactContext!!, opts)
      val loadMs = ms(t0)
      mapOf("handle" to put(e), "loadMs" to loadMs, "delegate" to delegateOf(delegate).name.lowercase())
    }

    // TextEmbedder has no batch call: one embed(text, formatContext) per text, in order. inferenceMs is the sum of the
    // times of those calls; building the format context and copying float[] -> List<Double> are outside it (postMs).
    AsyncFunction("embedTexts") { handle: Int, texts: List<String>, task: String, role: String ->
      val e = handles[handle] as? TextEmbedder ?: throw IllegalArgumentException("no text embedder with handle $handle")
      val ctx = textFormatContext(task, role)
      val perTextMs = ArrayList<Double>(texts.size)
      val raw = ArrayList<FloatArray>(texts.size)
      var inferenceNs = 0L
      for ((i, text) in texts.withIndex()) {
        val t0 = System.nanoTime()
        val r = if (ctx != null) e.embed(text, ctx) else e.embed(text)
        val dt = System.nanoTime() - t0
        inferenceNs += dt; perTextMs.add(dt / 1e6)
        raw.add(r.embeddingResult().embeddings().firstOrNull()?.floatEmbedding()
          ?: throw IllegalStateException("TextEmbedder returned no float embedding for text $i"))
      }
      val tp = System.nanoTime()
      val vectors = raw.map { v -> v.map { it.toDouble() } }
      mapOf("inferenceMs" to inferenceNs / 1e6, "perTextMs" to perTextMs, "postMs" to ms(tp), "dim" to (raw.firstOrNull()?.size ?: 0),
        "vectors" to vectors)
    }

    // ---------------- lifecycle ----------------

    AsyncFunction("release") { handle: Int ->
      when (val obj = handles.remove(handle)) {
        is AutoCloseable -> obj.close()
        null -> {}
        else -> {}
      }
      true
    }
  }
}
