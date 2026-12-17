import Foundation
// Implementation-only: the app target has no search path for the MediaPipe modules (see the podspec).
@_implementationOnly import MediaPipeTasksAudio

/// AudioTranscriber (ObjC MPPAudioTranscriber): one stateful session; transcribe(..., endOfStream: true) for a whole clip.
final class TranscriberRunner: ReleasableRunner {
  private var transcriber: AudioTranscriber?
  private(set) var info: [String: Any] = [:]

  private init() {}

  static func create(modelPath: String, delegate: String, prewarm: Bool, cacheDir: String) throws -> TranscriberRunner {
    let path = stripFileScheme(modelPath)
    guard FileManager.default.fileExists(atPath: path) else { throw BridgeError("model file not found: \(path)") }
    let o = AudioTranscriberOptions()
    o.baseOptions.modelAssetPath = path
    switch delegate.lowercased() {
    case "gpu": o.baseOptions.delegate = .GPU
    case "cpu", "", "default": o.baseOptions.delegate = .CPU
    default: throw BridgeError("unknown transcriber delegate '\(delegate)' (cpu | gpu)")
    }
    o.sampleRateHz = 16000
    o.cacheDirectory = cacheDir
    let r = TranscriberRunner()
    let t0 = MPClock.now()
    r.transcriber = try AudioTranscriber(options: o)
    let createMs = MPClock.ms(since: t0)
    var prewarmMs: Double? = nil
    if prewarm { let t1 = MPClock.now(); try r.transcriber?.prewarm(); prewarmMs = MPClock.ms(since: t1) }
    r.info = ["loadMs": createMs + (prewarmMs ?? 0), "createMs": createMs, "prewarmMs": prewarmMs as Any, "delegate": delegate.lowercased() == "gpu" ? "gpu" : "cpu"]
    return r
  }

  func transcribe(wavPath: String) throws -> [String: Any] {
    guard let tr = transcriber else { throw BridgeError("transcriber released") }
    let td = MPClock.now()
    let (samples, rate) = try readWav(wavPath)
    let decodeMs = MPClock.ms(since: td)
    guard rate == 16000 else { throw BridgeError("expected a 16 kHz WAV, got \(rate) Hz") }
    let t0 = MPClock.now()
    let r = try samples.withUnsafeBufferPointer { p in try tr.transcribe(samples: p.baseAddress, count: UInt(p.count), endOfStream: true) }
    let inferenceMs = MPClock.ms(since: t0)
    return [
      "inferenceMs": inferenceMs, "decodeMs": decodeMs, "text": r.text, "audioDurationMs": Double(samples.count) * 1000 / Double(rate),
      "segments": r.segments.map { s -> [String: Any] in
        ["text": s.transcript, "isFinal": s.isFinal, "fromMs": Double(s.fromTimestampInMilliseconds), "toMs": Double(s.toTimestampInMilliseconds)]
      },
    ]
  }

  func release() { try? transcriber?.close(); transcriber = nil }
}

/// TextToSpeech (Swift API in MediaPipeTasksAudio): unary synthesize() returns the whole 24 kHz clip.
final class TtsRunner: ReleasableRunner {
  private var tts: TextToSpeech?
  private(set) var info: [String: Any] = [:]

  private init() {}

  static func create(modelPath: String, delegate: String, voiceId: String, cacheDir: String) throws -> TtsRunner {
    let path = stripFileScheme(modelPath)
    guard FileManager.default.fileExists(atPath: path) else { throw BridgeError("model file not found: \(path)") }
    let d: TTSHardwareDelegate
    switch delegate.lowercased() {
    case "gpu": d = .gpu
    case "npu": d = .npu
    case "cpu", "", "default": d = .cpu
    default: throw BridgeError("unknown TTS delegate '\(delegate)' (cpu | gpu | npu)")
    }
    let opts = TextToSpeechOptions(baseOptions: TTSBaseOptions(modelAssetPath: path, delegate: d), defaultVoiceId: voiceId, cacheDirectory: cacheDir)
    let r = TtsRunner()
    let t0 = MPClock.now()
    r.tts = try TextToSpeech(options: opts)
    let loadMs = MPClock.ms(since: t0)
    let voices: [String]
    do { voices = try r.tts?.listVoices().map { $0.voiceId } ?? [] } catch { voices = ["listVoices failed: \(error.localizedDescription)"] }
    r.info = ["loadMs": loadMs, "delegate": delegate.lowercased(), "voices": voices]
    return r
  }

  func synthesize(text: String, voiceId: String, outPath: String) throws -> [String: Any] {
    guard let tts = tts else { throw BridgeError("TTS released") }
    let t0 = MPClock.now()
    let r = try tts.synthesize(text, options: SynthesisOptions(voiceId: voiceId))
    let inferenceMs = MPClock.ms(since: t0)
    let tw = MPClock.now()
    try writeWav(outPath, r.samples, r.sampleRateHz)
    var peak: Float = 0; var sq = 0.0
    for s in r.samples { peak = max(peak, abs(s)); sq += Double(s * s) }
    return [
      "inferenceMs": inferenceMs, "writeMs": MPClock.ms(since: tw), "wavPath": outPath, "sampleRate": r.sampleRateHz, "samples": r.samples.count,
      "audioDurationMs": Double(r.samples.count) * 1000 / Double(r.sampleRateHz), "peak": Double(peak), "rms": (sq / Double(max(1, r.samples.count))).squareRoot(),
      "words": r.wordTimestamps.count,
    ]
  }

  func release() { tts = nil } // no close(); deinit frees the native engine
}
