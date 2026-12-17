import ExpoModulesCore
import Foundation

/// B13 benchmark bridge to MediaPipe Tasks 1.2.2 (vendored SPM xcframeworks, see MediapipeBridge.podspec).
///
/// Every create* call returns `loadMs` and every run* call `inferenceMs`, both measured here with a monotonic clock
/// (`DispatchTime.now().uptimeNanoseconds`) around exactly one MediaPipe call (task creation / detect / segment /
/// transcribe / synthesize; for text embeddings the sum over the embed calls of a batch, one call per text). File I/O (image decode + ROI crop, WAV parse / write) and result marshalling are timed
/// separately and are NOT part of inferenceMs. Vision, audio and text live in separate files because MediaPipeTasksVision,
/// MediaPipeTasksAudio and MediaPipeTasksText all export `BaseOptions` / `Delegate`.
public class MediapipeBridgeModule: Module {
  private var handles: [Int: AnyObject] = [:]
  private var nextId = 1
  private let lock = NSLock()

  private func put(_ obj: AnyObject) -> Int {
    lock.lock(); defer { lock.unlock() }
    let id = nextId; nextId += 1; handles[id] = obj; return id
  }

  private func get(_ id: Int) -> AnyObject? {
    lock.lock(); defer { lock.unlock() }
    return handles[id]
  }

  private func cacheDir(_ sub: String) -> String {
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent(sub)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.path
  }

  public func definition() -> ModuleDefinition {
    Name("MediapipeBridge")

    Constants([
      "mediapipeVersion": MP_VERSION,
      "platform": "ios",
      "abi": MPClock.isSimulator ? "arm64-simulator" : "arm64",
    ])

    AsyncFunction("createVision") { (task: String, modelPath: String, delegate: String) throws -> [String: Any] in
      let (runner, loadMs) = try VisionRunner.create(task: task, modelPath: modelPath, delegate: delegate)
      return ["handle": self.put(runner), "loadMs": loadMs, "delegate": runner.delegateName, "labels": runner.labels]
    }

    AsyncFunction("createObjectDetector") { (modelPath: String, delegate: String, scoreThreshold: Double, maxResults: Int) throws -> [String: Any] in
      let (runner, loadMs) = try VisionRunner.createObjectDetector(modelPath: modelPath, delegate: delegate, scoreThreshold: scoreThreshold, maxResults: maxResults)
      return ["handle": self.put(runner), "loadMs": loadMs, "delegate": runner.delegateName, "labels": runner.labels]
    }

    AsyncFunction("runVision") { (handle: Int, imagePath: String, roi: [Double]?) throws -> [String: Any] in
      guard let runner = self.get(handle) as? VisionRunner else { throw BridgeError("no vision task with handle \(handle)") }
      return try runner.run(imagePath: imagePath, roi: roi)
    }

    AsyncFunction("createTranscriber") { (modelPath: String, delegate: String, prewarm: Bool) throws -> [String: Any] in
      let r = try TranscriberRunner.create(modelPath: modelPath, delegate: delegate, prewarm: prewarm, cacheDir: self.cacheDir("mediapipe-asr"))
      var out = r.info
      out["handle"] = self.put(r)
      return out
    }

    AsyncFunction("transcribe") { (handle: Int, wavPath: String) throws -> [String: Any] in
      guard let r = self.get(handle) as? TranscriberRunner else { throw BridgeError("no transcriber with handle \(handle)") }
      return try r.transcribe(wavPath: wavPath)
    }

    AsyncFunction("createTts") { (modelPath: String, delegate: String, voiceId: String) throws -> [String: Any] in
      let r = try TtsRunner.create(modelPath: modelPath, delegate: delegate, voiceId: voiceId, cacheDir: self.cacheDir("mediapipe-tts"))
      var out = r.info
      out["handle"] = self.put(r)
      return out
    }

    AsyncFunction("synthesize") { (handle: Int, text: String, voiceId: String, outPath: String) throws -> [String: Any] in
      guard let r = self.get(handle) as? TtsRunner else { throw BridgeError("no TTS with handle \(handle)") }
      return try r.synthesize(text: text, voiceId: voiceId, outPath: outPath)
    }

    AsyncFunction("createTextEmbedder") { (modelPath: String, delegate: String, l2Normalize: Bool) throws -> [String: Any] in
      let r = try TextEmbedderRunner.create(modelPath: modelPath, delegate: delegate, l2Normalize: l2Normalize)
      var out = r.info
      out["handle"] = self.put(r)
      return out
    }

    AsyncFunction("embedTexts") { (handle: Int, texts: [String], task: String, role: String) throws -> [String: Any] in
      guard let r = self.get(handle) as? TextEmbedderRunner else { throw BridgeError("no text embedder with handle \(handle)") }
      return try r.embed(texts: texts, task: task, role: role)
    }

    AsyncFunction("release") { (handle: Int) -> Bool in
      self.lock.lock()
      let obj = self.handles.removeValue(forKey: handle)
      self.lock.unlock()
      (obj as? ReleasableRunner)?.release()
      return true
    }
  }
}

let MP_VERSION = "1.2.2"

protocol ReleasableRunner: AnyObject { func release() }

struct BridgeError: Error, CustomStringConvertible, LocalizedError {
  let description: String
  init(_ d: String) { description = d }
  var errorDescription: String? { description }
}

enum MPClock {
  static func now() -> UInt64 { DispatchTime.now().uptimeNanoseconds }
  static func ms(since t0: UInt64) -> Double { Double(DispatchTime.now().uptimeNanoseconds - t0) / 1e6 }
  static var isSimulator: Bool {
    #if targetEnvironment(simulator)
    return true
    #else
    return false
    #endif
  }
}

func stripFileScheme(_ p: String) -> String { p.hasPrefix("file://") ? String(p.dropFirst(7)) : p }

/// Mono PCM16 / float32 WAV -> [Float] in [-1, 1].
func readWav(_ path: String) throws -> (samples: [Float], rate: Int) {
  let data = try Data(contentsOf: URL(fileURLWithPath: stripFileScheme(path)))
  let bytes = [UInt8](data)
  func u16(_ o: Int) -> Int { Int(bytes[o]) | Int(bytes[o + 1]) << 8 }
  func u32(_ o: Int) -> Int { u16(o) | u16(o + 2) << 16 }
  var pos = 12, rate = 0, channels = 1, bits = 16, format = 1
  while pos + 8 <= bytes.count {
    let id = String(bytes: bytes[pos..<pos + 4], encoding: .ascii) ?? ""
    let size = u32(pos + 4), body = pos + 8
    if id == "fmt " {
      format = u16(body); channels = u16(body + 2); rate = u32(body + 4); bits = u16(body + 14)
    } else if id == "data" {
      let step = channels * (bits / 8)
      let frames = size / step
      var out = [Float](repeating: 0, count: frames)
      data.withUnsafeBytes { raw in
        for i in 0..<frames {
          let off = body + i * step
          if format == 3 && bits == 32 {
            out[i] = raw.loadUnaligned(fromByteOffset: off, as: Float.self)
          } else {
            out[i] = Float(raw.loadUnaligned(fromByteOffset: off, as: Int16.self)) / 32768
          }
        }
      }
      return (out, rate)
    }
    pos = body + size + (size & 1)
  }
  throw BridgeError("no data chunk in \(path)")
}

func writeWav(_ path: String, _ samples: [Float], _ rate: Int) throws {
  var d = Data()
  func a(_ s: String) { d.append(s.data(using: .ascii)!) }
  func u32(_ v: Int) { var x = UInt32(v).littleEndian; d.append(Data(bytes: &x, count: 4)) }
  func u16(_ v: Int) { var x = UInt16(v).littleEndian; d.append(Data(bytes: &x, count: 2)) }
  a("RIFF"); u32(36 + samples.count * 2); a("WAVE"); a("fmt "); u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
  a("data"); u32(samples.count * 2)
  var pcm = [Int16](repeating: 0, count: samples.count)
  for (i, s) in samples.enumerated() { pcm[i] = Int16(max(-1, min(1, s)) * 32767) }
  pcm.withUnsafeBufferPointer { d.append(Data(buffer: $0)) }
  let url = URL(fileURLWithPath: stripFileScheme(path))
  try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
  try d.write(to: url)
}
