import Foundation
import UIKit
// Implementation-only: the app target has no search path for the MediaPipe modules (see the podspec).
@_implementationOnly import MediaPipeTasksVision

/// FaceDetector / FaceLandmarker / ImageSegmenter in IMAGE running mode.
final class VisionRunner: ReleasableRunner {
  let task: String
  let delegateName: String
  private(set) var labels: [String] = []
  private var detector: FaceDetector?
  private var landmarker: FaceLandmarker?
  private var segmenter: ImageSegmenter?
  private var objectDetector: ObjectDetector?

  private init(task: String, delegateName: String) { self.task = task; self.delegateName = delegateName }

  static func delegateOf(_ name: String) throws -> MediaPipeTasksVision.Delegate {
    switch name.lowercased() {
    case "gpu": return .GPU
    case "cpu", "", "default": return .CPU
    default: throw BridgeError("unknown vision delegate '\(name)' (cpu | gpu; iOS has no NPU option)")
    }
  }

  static func create(task: String, modelPath: String, delegate: String) throws -> (VisionRunner, Double) {
    let path = stripFileScheme(modelPath)
    guard FileManager.default.fileExists(atPath: path) else { throw BridgeError("model file not found: \(path)") }
    let d = try delegateOf(delegate)
    let r = VisionRunner(task: task, delegateName: d == .GPU ? "gpu" : "cpu")
    let t0 = MPClock.now()
    switch task {
    case "face":
      let o = FaceDetectorOptions()
      o.baseOptions.modelAssetPath = path; o.baseOptions.delegate = d; o.runningMode = .image
      r.detector = try FaceDetector(options: o)
    case "facemesh":
      let o = FaceLandmarkerOptions()
      o.baseOptions.modelAssetPath = path; o.baseOptions.delegate = d; o.runningMode = .image
      o.numFaces = 1; o.outputFaceBlendshapes = false; o.outputFacialTransformationMatrixes = false
      r.landmarker = try FaceLandmarker(options: o)
    case "segment":
      let o = ImageSegmenterOptions()
      o.baseOptions.modelAssetPath = path; o.baseOptions.delegate = d; o.runningMode = .image
      o.shouldOutputConfidenceMasks = true; o.shouldOutputCategoryMask = true
      let s = try ImageSegmenter(options: o)
      r.segmenter = s
      r.labels = s.labels
    default:
      throw BridgeError("unknown vision task '\(task)'")
    }
    return (r, MPClock.ms(since: t0))
  }

  /// ObjectDetector (2026-12-14). scoreThreshold and maxResults are creation options; maxResults <= 0 keeps the task default.
  static func createObjectDetector(modelPath: String, delegate: String, scoreThreshold: Double, maxResults: Int) throws -> (VisionRunner, Double) {
    let path = stripFileScheme(modelPath)
    guard FileManager.default.fileExists(atPath: path) else { throw BridgeError("model file not found: \(path)") }
    let d = try delegateOf(delegate)
    let r = VisionRunner(task: "object", delegateName: d == .GPU ? "gpu" : "cpu")
    let t0 = MPClock.now()
    let o = ObjectDetectorOptions()
    o.baseOptions.modelAssetPath = path; o.baseOptions.delegate = d; o.runningMode = .image
    o.scoreThreshold = Float(scoreThreshold)
    if maxResults > 0 { o.maxResults = maxResults }
    r.objectDetector = try ObjectDetector(options: o)
    return (r, MPClock.ms(since: t0))
  }

  private func loadImage(_ path: String, roi: [Double]?) throws -> UIImage {
    guard let img = UIImage(contentsOfFile: stripFileScheme(path)), let cg = img.cgImage else { throw BridgeError("cannot decode image \(path)") }
    guard let roi = roi, roi.count == 4 else { return UIImage(cgImage: cg, scale: 1, orientation: .up) }
    let w = Double(cg.width), h = Double(cg.height)
    let rect = CGRect(x: roi[0] * w, y: roi[1] * h, width: (roi[2] - roi[0]) * w, height: (roi[3] - roi[1]) * h).integral
    guard let crop = cg.cropping(to: rect) else { throw BridgeError("ROI crop failed") }
    return UIImage(cgImage: crop, scale: 1, orientation: .up)
  }

  func run(imagePath: String, roi: [Double]?) throws -> [String: Any] {
    let td = MPClock.now()
    let ui = try loadImage(imagePath, roi: roi)
    let image = try MPImage(uiImage: ui)
    let decodeMs = MPClock.ms(since: td)
    let w = Double(ui.size.width), h = Double(ui.size.height)
    var inferenceMs = 0.0
    var tp = MPClock.now()
    var out: [String: Any] = [:]
    if let det = detector {
      let t0 = MPClock.now(); let r = try det.detect(image: image); inferenceMs = MPClock.ms(since: t0); tp = MPClock.now()
      out["faces"] = r.detections.map { d -> [String: Any] in
        let b = d.boundingBox
        return [
          "score": Double(d.categories.first?.score ?? -1),
          "box": [Double(b.minX) / w, Double(b.minY) / h, Double(b.maxX) / w, Double(b.maxY) / h],
          "landmarks": (d.keypoints ?? []).enumerated().map { (i, k) -> [String: Any] in
            ["name": k.label ?? String(i), "x": Double(k.location.x), "y": Double(k.location.y), "score": Double(k.score)]
          },
        ]
      }
    } else if let od = objectDetector {
      let t0 = MPClock.now(); let r = try od.detect(image: image); inferenceMs = MPClock.ms(since: t0); tp = MPClock.now()
      out["detections"] = r.detections.map { d -> [String: Any] in
        let b = d.boundingBox
        let c = d.categories.first
        return [
          "label": c?.categoryName ?? "",
          "index": c?.index ?? -1,
          "score": Double(c?.score ?? -1),
          "box": [Double(b.minX) / w, Double(b.minY) / h, Double(b.maxX) / w, Double(b.maxY) / h],
        ]
      }
    } else if let lm = landmarker {
      let t0 = MPClock.now(); let r = try lm.detect(image: image); inferenceMs = MPClock.ms(since: t0); tp = MPClock.now()
      out["faces"] = r.faceLandmarks.map { pts -> [String: Any] in
        let xs = pts.map { Double($0.x) }, ys = pts.map { Double($0.y) }
        return [
          "score": -1.0,
          "box": [xs.min() ?? 0, ys.min() ?? 0, xs.max() ?? 0, ys.max() ?? 0],
          "landmarks": pts.enumerated().map { (i, p) -> [String: Any] in ["name": String(i), "x": Double(p.x), "y": Double(p.y), "z": Double(p.z)] },
        ]
      }
    } else if let seg = segmenter {
      let t0 = MPClock.now(); let r = try seg.segment(image: image); inferenceMs = MPClock.ms(since: t0); tp = MPClock.now()
      let masks = r.confidenceMasks ?? []
      out["masks"] = masks.count
      if let m = masks.last {
        let n = m.width * m.height
        let f = m.float32Data
        var on = 0; var sum = 0.0
        for i in 0..<n { let v = f[i]; if v >= 0.5 { on += 1 }; sum += Double(v) }
        out["maskWidth"] = m.width; out["maskHeight"] = m.height
        out["personFraction"] = Double(on) / Double(max(1, n)); out["meanConfidence"] = sum / Double(max(1, n))
      } else {
        out["maskWidth"] = 0; out["maskHeight"] = 0; out["personFraction"] = -1.0; out["meanConfidence"] = 0.0
      }
      if let cm = r.categoryMask {
        let n = cm.width * cm.height; let u = cm.uint8Data
        var nz = 0
        for i in 0..<n where u[i] != 0 { nz += 1 }
        out["categoryMaskNonZeroFraction"] = Double(nz) / Double(max(1, n))
      }
    } else {
      throw BridgeError("vision runner without a task")
    }
    return ["inferenceMs": inferenceMs, "decodeMs": decodeMs, "postMs": MPClock.ms(since: tp), "width": Int(w), "height": Int(h), "result": out]
  }

  func release() { detector = nil; landmarker = nil; segmenter = nil; objectDetector = nil }
}
