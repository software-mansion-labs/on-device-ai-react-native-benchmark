import { requireNativeModule } from 'expo-modules-core';

/** Delegates MediaPipe Tasks accept: Android BaseOptions.Delegate CPU / GPU / NPU; iOS vision + ASR + text CPU / GPU, TTS cpu / gpu / npu. */
export type MpDelegate = 'cpu' | 'gpu' | 'npu';
export type VisionTask = 'face' | 'facemesh' | 'segment';

/** Every *Ms number is measured natively with a monotonic clock (Android System.nanoTime, iOS DispatchTime uptime). */
export interface VisionLoad { handle: number; loadMs: number; delegate: string; labels: string[] }
export interface MpLandmark { name: string; x: number; y: number; z?: number; score?: number | null }
/** ObjectDetector result: the top category of each detection; box normalised [x1, y1, x2, y2]. */
export interface MpObject { label: string; index: number; score: number; box: [number, number, number, number] }
export interface MpFace { score: number; box: [number, number, number, number]; landmarks: MpLandmark[] }
export interface VisionRun {
  /** Time of the one MediaPipe call (detect / segment): MediaPipe's own pre-processing, inference and graph post-processing. */
  inferenceMs: number;
  /** Image file decode + ROI crop + MPImage wrap (not in inferenceMs). */
  decodeMs: number;
  /** Result marshalling / mask reduction after the call (not in inferenceMs). */
  postMs: number;
  width: number;
  height: number;
  result: {
    faces?: MpFace[];
    detections?: MpObject[];
    masks?: number;
    maskWidth?: number;
    maskHeight?: number;
    /** Fraction of mask pixels with person confidence >= 0.5 (last confidence mask). */
    personFraction?: number;
    meanConfidence?: number;
    categoryMaskNonZeroFraction?: number | null;
  };
}
export interface TranscriberLoad { handle: number; loadMs: number; createMs: number; prewarmMs: number | null; delegate: string }
export interface TranscribeRun {
  inferenceMs: number;
  decodeMs: number;
  text: string;
  audioDurationMs: number;
  segments: Array<{ text: string; isFinal: boolean; fromMs: number; toMs: number }>;
}
export interface TtsLoad { handle: number; loadMs: number; delegate: string; voices: string[] }
export interface SynthesizeRun {
  inferenceMs: number;
  writeMs: number;
  wavPath: string;
  sampleRate: number;
  samples: number;
  audioDurationMs: number;
  peak: number;
  rms: number;
  words: number;
}
/** EmbeddingGemma task prompt MediaPipe renders around the text (TextFormatContext); 'none' = plain embed(text). */
export type EmbedTask = 'none' | 'semantic-similarity' | 'retrieval-query' | 'retrieval-document';
export type EmbedRole = 'query' | 'document';
export interface TextEmbedderLoad { handle: number; loadMs: number; delegate: string }
export interface EmbedTextsRun {
  /** Sum of the times of the TextEmbedder.embed calls (one per text; the task has no batch call). */
  inferenceMs: number;
  perTextMs: number[];
  /** Copy of the float vectors into bridge arrays (not in inferenceMs). */
  postMs: number;
  dim: number;
  vectors: number[][];
}

interface NativeMediapipeBridge {
  mediapipeVersion: string;
  platform: 'ios' | 'android';
  abi: string;
  createVision(task: VisionTask, modelPath: string, delegate: MpDelegate): Promise<VisionLoad>;
  /** ObjectDetector in IMAGE mode; maxResults <= 0 keeps the task default (all results). Run it with runVision. */
  createObjectDetector(modelPath: string, delegate: MpDelegate, scoreThreshold: number, maxResults: number): Promise<VisionLoad>;
  runVision(handle: number, imagePath: string, roi: number[] | null): Promise<VisionRun>;
  createTranscriber(modelPath: string, delegate: MpDelegate, prewarm: boolean): Promise<TranscriberLoad>;
  transcribe(handle: number, wavPath: string): Promise<TranscribeRun>;
  createTts(modelPath: string, delegate: MpDelegate, voiceId: string): Promise<TtsLoad>;
  synthesize(handle: number, text: string, voiceId: string, outPath: string): Promise<SynthesizeRun>;
  createTextEmbedder(modelPath: string, delegate: MpDelegate, l2Normalize: boolean): Promise<TextEmbedderLoad>;
  embedTexts(handle: number, texts: string[], task: EmbedTask, role: EmbedRole): Promise<EmbedTextsRun>;
  release(handle: number): Promise<boolean>;
}

let native: NativeMediapipeBridge | null = null;
/** Lazy, so importing this file in a binary without the module does not throw until it is used. */
export function mediapipe(): NativeMediapipeBridge {
  if (!native) native = requireNativeModule<NativeMediapipeBridge>('MediapipeBridge');
  return native;
}
