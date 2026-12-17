/**
 * Tool-neutral vision outputs. Every vision adapter (RNE, ONNX Runtime, TFLite, MediaPipe, ...)
 * maps its library's output into these shapes so scoring and the report compare like with like.
 * Coordinates are normalised to the source image: x / width, y / height, in 0..1.
 */

/** [x1, y1, x2, y2], normalised 0..1, x1 <= x2, y1 <= y2. */
export type Box = [number, number, number, number];

export interface Detection {
  label: string;
  score: number;
  box: Box;
}

export interface Landmark {
  /** Name or index of the point in the model's landmark list. */
  name: string;
  x: number;
  y: number;
  /** Depth in the same (normalised x) units, when the model regresses it (Face Mesh). */
  z?: number;
  score?: number;
}

export interface FaceDetection {
  score: number;
  box: Box;
  landmarks: Landmark[];
}

export interface SegmentationSummary {
  labels: string[];
  width: number;
  height: number;
  /** Fraction of pixels assigned to each label, same order as `labels`. */
  pixelFraction: number[];
}

export interface OcrLine {
  text: string;
  score: number;
  /** Axis-aligned hull of the text quad, normalised. */
  box: Box;
}

export interface OcrResult {
  lines: OcrLine[];
  /** All lines joined with "\n", reading order as returned by the library. */
  text: string;
}
