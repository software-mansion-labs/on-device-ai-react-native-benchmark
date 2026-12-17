import Foundation
// Implementation-only: the app target has no search path for the MediaPipe modules (see the podspec).
@_implementationOnly import MediaPipeTasksText

/// TextEmbedder (ObjC MPPTextEmbedder). No batch call: one embed(text:textFormatContext:) per text.
final class TextEmbedderRunner: ReleasableRunner {
  private var embedder: TextEmbedder?
  private(set) var info: [String: Any] = [:]

  private init() {}

  static func create(modelPath: String, delegate: String, l2Normalize: Bool) throws -> TextEmbedderRunner {
    let path = stripFileScheme(modelPath)
    guard FileManager.default.fileExists(atPath: path) else { throw BridgeError("model file not found: \(path)") }
    let o = TextEmbedderOptions()
    o.baseOptions.modelAssetPath = path
    switch delegate.lowercased() {
    case "gpu": o.baseOptions.delegate = .GPU
    case "cpu", "", "default": o.baseOptions.delegate = .CPU
    default: throw BridgeError("unknown text embedder delegate '\(delegate)' (cpu | gpu; iOS has no NPU option)")
    }
    o.l2Normalize = l2Normalize
    let r = TextEmbedderRunner()
    let t0 = MPClock.now()
    r.embedder = try TextEmbedder(options: o)
    r.info = ["loadMs": MPClock.ms(since: t0), "delegate": delegate.lowercased() == "gpu" ? "gpu" : "cpu"]
    return r
  }

  /// EmbeddingGemma prompt format: MediaPipe renders "task: <name> | query: <text>" for the query role and
  /// "title: <title or none> | text: <text>" for a document. task "none" = embed(text:) without a format context.
  private static func formatContext(task: String, role: String) throws -> TextFormatContext? {
    let c = TextFormatContext()
    switch task.lowercased() {
    case "none", "": return nil
    case "semantic-similarity": c.embeddingType = .semanticSimilarity
    case "retrieval-query": c.embeddingType = .retrievalQuery
    case "retrieval-document": c.embeddingType = .retrievalDocument
    default: throw BridgeError("unknown embedding task '\(task)' (none | semantic-similarity | retrieval-query | retrieval-document)")
    }
    switch role.lowercased() {
    case "query": c.textRole = .query
    case "document": c.textRole = .document
    default: throw BridgeError("unknown text role '\(role)' (query | document)")
    }
    return c
  }

  /// inferenceMs = sum of the times of the embed calls; the NSNumber -> Double copy is outside it (postMs).
  func embed(texts: [String], task: String, role: String) throws -> [String: Any] {
    guard let e = embedder else { throw BridgeError("text embedder released") }
    let ctx = try TextEmbedderRunner.formatContext(task: task, role: role)
    var perTextMs: [Double] = []; perTextMs.reserveCapacity(texts.count)
    var raw: [[NSNumber]] = []; raw.reserveCapacity(texts.count)
    var inferenceMs = 0.0
    for (i, text) in texts.enumerated() {
      let t0 = MPClock.now()
      let r = ctx != nil ? try e.embed(text: text, textFormatContext: ctx) : try e.embed(text: text)
      let dt = MPClock.ms(since: t0)
      inferenceMs += dt; perTextMs.append(dt)
      guard let v = r.embeddingResult.embeddings.first?.floatEmbedding else { throw BridgeError("TextEmbedder returned no float embedding for text \(i)") }
      raw.append(v)
    }
    let tp = MPClock.now()
    let vectors = raw.map { $0.map { $0.doubleValue } }
    return ["inferenceMs": inferenceMs, "perTextMs": perTextMs, "postMs": MPClock.ms(since: tp), "dim": raw.first?.count ?? 0, "vectors": vectors]
  }

  func release() { embedder = nil } // no close(); deinit frees the task runner
}
