import { Platform } from 'react-native';
import { detectFaces, getVisionAvailability, labelImage, prepareVision, recognizeText, type VisionAvailability, type VisionFeature } from 'expo-ai-kit';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput, SmokeInput } from '@bench/harness-ts';
import type { Box, OcrLine, OcrResult } from '@bench/vision-pre-post';
import { smokeAssetPath } from '../../smokeAssets';
import { AIKIT_TOOL, AIKIT_VERSION, perPlatform, systemBackend } from './common';

export interface VisionInput {
  /** Path of a JPEG image; omitted = the bundled smoke image (bench/data/smoke/person-text-09633b5033c39b07.jpg). */
  image?: string;
}

/** Same smoke image id as the RNE (A10), onnxruntime (B4) and fast-tflite (B5) vision adapters. */
export const VISION_SMOKE_ID = 'smoke-textvqa-09633b5033c39b07';
/** Same words the RNE OCR adapter accepts: jersey numbers 15 / 9 / 28 and the "Reebok" / "Easton" brand marks. */
const SMOKE_TEXT = /reebok|easton|\b(15|9|28)\b/i;
/** Labels that make sense for three baseball players (Apple Vision identifiers or ML Kit words). */
const SMOKE_LABELS = /person|people|human|adult|man|men|player|sport|baseball|team|crowd|uniform|jersey|athlete|game/i;

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const xywhToBox = (b: { x: number; y: number; width: number; height: number }): Box => [r4(b.x), r4(b.y), r4(b.x + b.width), r4(b.y + b.height)];

type FeatureKey = keyof VisionAvailability;

/**
 * Shared base of the B7 vision adapters. The package takes an image FILE (`{ uri }`) and decodes it natively (EXIF
 * upright), so there is no JS decode: the timed run() covers native decode + inference + result marshalling. iOS: Apple
 * Vision (VN* requests, OS models; the package refuses face detection and labels on the Simulator at compile time).
 * Android: ML Kit (face detection and image labeling bundled in the APK, text recognition v2 = Google Play services
 * module, installed by `prepareVision`). No knobs for compute unit.
 */
abstract class AikitVisionAdapter<O> implements BenchAdapter<VisionInput, O> {
  abstract id: string;
  abstract defaultModelId: string;
  abstract smokeInput: SmokeInput<VisionInput>;
  protected abstract feature: VisionFeature;
  protected abstract featureKey: FeatureKey;
  protected abstract engine: string;
  tool = AIKIT_TOOL;
  toolVersion = AIKIT_VERSION;
  family = 'vision' as const;
  variant = 'native' as const;

  private model: ModelRef | null = null;
  private availability = '';

  protected abstract infer(uri: string): Promise<{ output: O; params?: Record<string, unknown> }>;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const before = (await getVisionAvailability())[this.featureKey];
    if (before.status === 'unavailable') throw new Error(`getVisionAvailability().${this.featureKey} = unavailable (${before.reason})`);
    if (before.status !== 'available') await prepareVision({ features: [this.feature] });
    const after = (await getVisionAvailability())[this.featureKey];
    if (after.status !== 'available') throw new Error(`${this.featureKey} still ${after.status} after prepareVision()`);
    this.availability = `${before.status} -> ${after.status}`;
    this.model = model;
  }

  decodeInput(input: PlanInput): VisionInput {
    const payload = (input.payload ?? {}) as Partial<VisionInput>;
    return { image: (payload.image ?? input.uri)?.replace(/^file:\/\//, '') };
  }

  /** Untimed: resolves (and on first use copies) the bundled smoke asset. */
  async beforeRun(): Promise<void> {
    await smokeAssetPath('image');
  }

  async run(input: VisionInput, _opts: RunOpts): Promise<RunOutput<O>> {
    if (!this.model) throw new Error(`${this.id}: run before load`);
    const path = input.image ?? (await smokeAssetPath('image'));
    const { output, params } = await this.infer(`file://${path}`);
    return {
      output,
      meta: {
        backend: systemBackend(this.engine),
        engineMs: null,
        params: { ...params, availability: this.availability, imageDecode: 'native, inside the timed call', platform: Platform.OS },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}

/** OCR: Apple Vision VNRecognizeTextRequest (accurate, language correction) / ML Kit Text Recognition v2 (Latin). */
export class AikitOcrAdapter extends AikitVisionAdapter<OcrResult & { blocks: number }> {
  id = `${AIKIT_TOOL}/vision-ocr`;
  defaultModelId = perPlatform('apple-vision-text-recognition-system', 'mlkit-text-recognition-v2-latin-system');
  protected feature = 'text-recognition' as const;
  protected featureKey = 'textRecognition' as const;
  protected engine = Platform.OS === 'ios' ? 'Apple Vision VNRecognizeTextRequest (accurate)' : 'ML Kit Text Recognition v2 Latin (Google Play services module)';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as OcrResult;
      const text = o?.text ?? '';
      return { pass: SMOKE_TEXT.test(text), note: `${o?.lines?.length ?? 0} lines: ${text.replace(/\n/g, ' | ').slice(0, 80)}` };
    },
  };

  protected async infer(uri: string) {
    const r = await recognizeText({ uri });
    const lines: OcrLine[] = r.blocks.flatMap((b) => b.lines.map((l) => ({ text: l.text, score: r4(l.confidence ?? -1), box: xywhToBox(l.bounds) })));
    return {
      output: { lines, text: lines.map((l) => l.text).join('\n'), blocks: r.blocks.length },
      params: { options: 'defaults (iOS accurate + language correction, auto language; Android Latin)', score: 'line confidence, -1 = not reported' },
    };
  }
}

export interface LabelOutput {
  labels: Array<{ label: string; score: number }>;
  count: number;
}

/** Image labelling: Apple Vision VNClassifyImageRequest (~1,300 ids) / ML Kit Image Labeling (bundled, ~400 labels). */
export class AikitLabelsAdapter extends AikitVisionAdapter<LabelOutput> {
  id = `${AIKIT_TOOL}/vision-labels`;
  defaultModelId = perPlatform('apple-vision-classify-image-system', 'mlkit-image-labeling-bundled');
  protected feature = 'image-labeling' as const;
  protected featureKey = 'imageLabeling' as const;
  protected engine = Platform.OS === 'ios' ? 'Apple Vision VNClassifyImageRequest' : 'ML Kit Image Labeling (bundled base model)';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as LabelOutput;
      const top = (o?.labels ?? []).slice(0, 5);
      return { pass: top.some((l) => SMOKE_LABELS.test(l.label)), note: top.map((l) => `${l.label} ${l.score.toFixed(2)}`).join(', ') };
    },
  };

  protected async infer(uri: string) {
    const maxResults = 10;
    const minConfidence = 0.1;
    const labels = (await labelImage({ uri }, { maxResults, minConfidence })).map((l) => ({ label: l.label, score: r4(l.confidence) }));
    return { output: { labels, count: labels.length }, params: { maxResults, minConfidence, taxonomy: Platform.OS === 'ios' ? 'Apple Vision identifiers' : 'ML Kit base labels' } };
  }
}

export interface FaceOutput {
  faces: Array<{ score: number | null; box: Box; landmarks: [] }>;
  count: number;
  width: number;
  height: number;
}

/** Face boxes: Apple Vision VNDetectFaceRectanglesRequest / ML Kit Face Detection (bundled). Whole image, no ROI crop. */
export class AikitFacesAdapter extends AikitVisionAdapter<FaceOutput> {
  id = `${AIKIT_TOOL}/vision-faces`;
  defaultModelId = perPlatform('apple-vision-face-rectangles-system', 'mlkit-face-detection-bundled');
  protected feature = 'face-detection' as const;
  protected featureKey = 'faceDetection' as const;
  protected engine = Platform.OS === 'ios' ? 'Apple Vision VNDetectFaceRectanglesRequest' : 'ML Kit Face Detection (bundled, downscaled decode)';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as FaceOutput;
      return { pass: (o?.count ?? 0) >= 1, note: `${o?.count ?? 0} face(s) on ${o?.width}x${o?.height}${o?.faces?.[0] ? `, largest ${JSON.stringify(o.faces[0].box)}` : ''}` };
    },
  };

  protected async infer(uri: string) {
    const r = await detectFaces({ uri });
    const faces = r.faces.map((f) => ({ score: f.confidence != null ? r4(f.confidence) : null, box: xywhToBox(f.bounds), landmarks: [] as [] }));
    return { output: { faces, count: faces.length, width: r.width, height: r.height }, params: { roi: null, coords: 'normalised to the full image', order: 'largest first (package)' } };
  }
}
