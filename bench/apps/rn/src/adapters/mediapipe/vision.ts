import { mediapipe, type MpDelegate, type VisionRun, type VisionTask } from 'bench-mediapipe-bridge';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput, SmokeInput } from '@bench/harness-ts';
import type { Box, FaceDetection, SegmentationSummary } from '@bench/vision-pre-post';
import { smokeAssetPath } from '../../smokeAssets';
import { MP_TOOL, MP_VERSION, TIMING_SOURCES, modelPath, mpBackend, nativeInfo, requestedDelegate } from './common';

export interface VisionInput {
  /** Path of a JPEG image; omitted = the bundled smoke image (bench/data/smoke/person-text-09633b5033c39b07.jpg). */
  image?: string;
  /** Optional normalised ROI [x1,y1,x2,y2]; cropped natively, outside the inference timer. */
  roi?: Box;
}

/** Same smoke image id as every other vision adapter. */
export const VISION_SMOKE_ID = 'smoke-textvqa-09633b5033c39b07';
/**
 * Same ROI as the RNE BlazeFace adapter (rne/face.ts BLAZEFACE_SMOKE_ROI, copied: importing rne/ would load
 * react-native-executorch, which the `native` binary does not link): a 300x300 px upper-body crop of the centre player.
 * The faces on the full 1024x685 image are ~6% of the frame, too small for BlazeFace short range. FaceLandmarker runs its
 * own BlazeFace first, so it gets the same crop (RNE's Face Mesh takes a tight 120x120 face crop instead).
 */
export const FACE_SMOKE_ROI: Box = [0.368, 0.295, 0.661, 0.733];

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

abstract class MpVisionAdapter<O> implements BenchAdapter<VisionInput, O> {
  abstract id: string;
  abstract defaultModelId: string;
  abstract smokeInput: SmokeInput<VisionInput>;
  protected abstract task: VisionTask;
  protected abstract taskName: string;
  tool = MP_TOOL;
  toolVersion = MP_VERSION;
  family = 'vision' as const;
  variant = 'native' as const;

  private handle: number | null = null;
  private delegate: MpDelegate = 'cpu';
  private loadMs: number | null = null;
  private jsLoadMs: number | null = null;
  protected labels: string[] = [];

  protected abstract map(run: VisionRun): { output: O; params?: Record<string, unknown> };

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.delegate = requestedDelegate(opts);
    const t0 = performance.now();
    const r = await mediapipe().createVision(this.task, modelPath(model), this.delegate);
    this.jsLoadMs = performance.now() - t0;
    this.handle = r.handle;
    this.loadMs = r.loadMs;
    this.labels = r.labels ?? [];
  }

  decodeInput(input: PlanInput): VisionInput {
    const payload = (input.payload ?? {}) as Partial<VisionInput>;
    return { image: (payload.image ?? input.uri)?.replace(/^file:\/\//, ''), roi: payload.roi };
  }

  /** Untimed: resolves (and on first use copies) the bundled smoke asset. */
  async beforeRun(): Promise<void> {
    await smokeAssetPath('image');
  }

  async run(input: VisionInput, _opts: RunOpts): Promise<RunOutput<O>> {
    if (this.handle == null) throw new Error(`${this.id}: run before load`);
    const path = input.image ?? (await smokeAssetPath('image'));
    const run = await mediapipe().runVision(this.handle, path, input.roi ?? null);
    const { output, params } = this.map(run);
    return {
      output,
      meta: {
        backend: mpBackend(this.delegate, `${this.taskName}, IMAGE running mode`),
        engineMs: run.inferenceMs,
        loadMs: this.loadMs,
        clock: 'monotonic-native',
        params: {
          ...params,
          task: this.taskName,
          inputW: run.width,
          inputH: run.height,
          roi: input.roi ?? null,
          imageDecode: 'native (Android BitmapFactory ARGB_8888 / iOS UIImage + CGImage crop), outside engineMs, inside e2eMs',
          nativeDecodeMs: run.decodeMs,
          nativePostMs: run.postMs,
          jsLoadMs: this.jsLoadMs,
          timingSources: TIMING_SOURCES,
          ...nativeInfo(),
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.handle != null) await mediapipe().release(this.handle);
    this.handle = null;
  }
}

export interface FaceOutput {
  faces: FaceDetection[];
  count: number;
}

function mapFaces(run: VisionRun): FaceOutput {
  const faces: FaceDetection[] = (run.result.faces ?? []).map((f) => ({
    score: r4(f.score),
    box: f.box.map(r4) as Box,
    landmarks: f.landmarks.map((l) => ({ name: l.name, x: r4(l.x), y: r4(l.y), ...(l.z != null ? { z: r4(l.z) } : {}), ...(l.score != null ? { score: r4(l.score) } : {}) })),
  }));
  return { faces, count: faces.length };
}

/** MediaPipe FaceDetector with BlazeFace short range: boxes + 6 keypoints. */
export class MpFaceAdapter extends MpVisionAdapter<FaceOutput> {
  id = `${MP_TOOL}/vision-face`;
  defaultModelId = 'blazeface-short-range-mediapipe-fp16';
  protected task = 'face' as const;
  protected taskName = 'FaceDetector';
  smokeInput = {
    id: `${VISION_SMOKE_ID}-roi-face9`,
    input: { roi: FACE_SMOKE_ROI } as VisionInput,
    sanity: (out: unknown) => {
      const o = out as FaceOutput;
      const f = o?.faces?.[0];
      return { pass: (o?.count ?? 0) >= 1, note: `${o?.count ?? 0} face(s)${f ? `, top ${f.score} with ${f.landmarks.length} landmarks, box ${JSON.stringify(f.box)}` : ''}` };
    },
  };

  protected map(run: VisionRun) {
    return { output: mapFaces(run), params: { minDetectionConfidence: 0.5, coords: 'normalised to the ROI crop' } };
  }
}

/** MediaPipe FaceLandmarker (.task: BlazeFace + Face Mesh V2), one face, no blendshapes: 478 3-D landmarks. */
export class MpFaceMeshAdapter extends MpVisionAdapter<FaceOutput> {
  id = `${MP_TOOL}/vision-facemesh`;
  defaultModelId = 'face-landmarker-mediapipe-fp16';
  protected task = 'facemesh' as const;
  protected taskName = 'FaceLandmarker';
  smokeInput = {
    id: `${VISION_SMOKE_ID}-roi-face9`,
    input: { roi: FACE_SMOKE_ROI } as VisionInput,
    sanity: (out: unknown) => {
      const o = out as FaceOutput;
      const f = o?.faces?.[0];
      const n = f?.landmarks.length ?? 0;
      // Same criterion as the RNE Face Mesh adapter: one face with >= 468 landmarks (MediaPipe V2 returns 478 = 468 + 10 iris).
      return { pass: (o?.count ?? 0) >= 1 && n >= 468, note: `${o?.count ?? 0} face(s), ${n} landmarks${f ? `, box ${JSON.stringify(f.box)}` : ''}` };
    },
  };

  protected map(run: VisionRun) {
    return {
      output: mapFaces(run),
      params: { numFaces: 1, outputFaceBlendshapes: false, score: 'not reported by FaceLandmarker (-1)', box: 'min/max of the landmarks', coords: 'normalised to the ROI crop' },
    };
  }
}

/** MediaPipe ImageSegmenter with the square selfie segmenter (256x256): person confidence mask reduced to pixel fractions. */
export class MpSelfieSegAdapter extends MpVisionAdapter<SegmentationSummary> {
  id = `${MP_TOOL}/vision-segment`;
  defaultModelId = 'selfie-segmenter-mediapipe-fp16';
  protected task = 'segment' as const;
  protected taskName = 'ImageSegmenter';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as SegmentationSummary;
      const person = o?.pixelFraction?.[o.labels.indexOf('person')] ?? 0;
      // Same bounds as the RNE selfie adapter.
      return { pass: person >= 0.02 && person <= 0.95, note: `person ${(person * 100).toFixed(1)}% of pixels (${o?.width}x${o?.height} mask)` };
    },
  };

  protected map(run: VisionRun) {
    const r = run.result;
    const person = r.personFraction ?? -1;
    return {
      output: { labels: ['background', 'person'], width: r.maskWidth ?? 0, height: r.maskHeight ?? 0, pixelFraction: [r4(1 - person), r4(person)] },
      params: {
        modelLabels: this.labels,
        confidenceMasks: r.masks,
        maskReduction: 'last confidence mask >= 0.5, counted natively after the timed call',
        meanConfidence: r.meanConfidence != null ? r4(r.meanConfidence) : null,
        categoryMaskNonZeroFraction: r.categoryMaskNonZeroFraction != null ? r4(r.categoryMaskNonZeroFraction) : null,
      },
    };
  }
}
