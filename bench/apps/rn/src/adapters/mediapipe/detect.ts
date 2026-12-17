import { mediapipe, type MpDelegate } from 'bench-mediapipe-bridge';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import type { Detection } from '@bench/vision-pre-post';
import { smokeAssetPath } from '../../smokeAssets';
import { MEASURE_DETECTION } from '../shared';
import { MP_TOOL, MP_VERSION, TIMING_SOURCES, modelPath, mpBackend, nativeInfo, requestedDelegate } from './common';
import { VISION_SMOKE_ID, type VisionInput } from './vision';

export interface DetectOutput {
  detections: Detection[];
  count: number;
  persons: number;
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/**
 * MediaPipe Object Detector (2026-12-14) through bench-mediapipe-bridge: `ObjectDetector` in IMAGE running mode. The
 * task does the whole pipeline itself (resize, inference, box decoding, NMS, label lookup), so there is no pre- or
 * post-processing in the app; the adapter only renames fields. The score threshold and the result cap are creation
 * options of the task, so they are set at load: 0.001 and 100 by default (the settings of the other detectors in
 * measure mode, for a fair COCO mAP), or `loadOpts.scoreThreshold` / `loadOpts.maxDetections` from the plan step.
 * Labels are the model's own category names (the official MediaPipe models are trained on COCO).
 */
export class MpObjectAdapter implements BenchAdapter<VisionInput, DetectOutput> {
  id = `${MP_TOOL}/vision-detect`;
  tool = MP_TOOL;
  toolVersion = MP_VERSION;
  family = 'vision' as const;
  variant = 'native' as const;
  defaultModelId = 'efficientdet-lite0-mediapipe-fp32';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as DetectOutput;
      const top = (o?.detections ?? []).slice(0, 4).map((d) => `${d.label} ${d.score.toFixed(2)}`).join(', ');
      return { pass: (o?.persons ?? 0) >= 1, note: `${o?.persons ?? 0} person / ${o?.count ?? 0} boxes: ${top}` };
    },
  };

  private handle: number | null = null;
  private delegate: MpDelegate = 'cpu';
  private loadMs: number | null = null;
  private jsLoadMs: number | null = null;
  private limits = { scoreThreshold: MEASURE_DETECTION.scoreThreshold as number, maxDetections: MEASURE_DETECTION.maxDetections as number };

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.delegate = requestedDelegate(opts);
    const o = opts as { scoreThreshold?: unknown; maxDetections?: unknown };
    this.limits = {
      scoreThreshold: typeof o.scoreThreshold === 'number' ? o.scoreThreshold : MEASURE_DETECTION.scoreThreshold,
      maxDetections: typeof o.maxDetections === 'number' ? o.maxDetections : MEASURE_DETECTION.maxDetections,
    };
    const t0 = performance.now();
    const r = await mediapipe().createObjectDetector(modelPath(model), this.delegate, this.limits.scoreThreshold, this.limits.maxDetections);
    this.jsLoadMs = performance.now() - t0;
    this.handle = r.handle;
    this.loadMs = r.loadMs;
  }

  decodeInput(input: PlanInput): VisionInput {
    const payload = (input.payload ?? {}) as Partial<VisionInput>;
    return { image: (payload.image ?? input.uri)?.replace(/^file:\/\//, '') };
  }

  /** Untimed: resolves (and on first use copies) the bundled smoke asset. */
  async beforeRun(): Promise<void> {
    await smokeAssetPath('image');
  }

  async run(input: VisionInput, _opts: RunOpts): Promise<RunOutput<DetectOutput>> {
    if (this.handle == null) throw new Error(`${this.id}: run before load`);
    const path = input.image ?? (await smokeAssetPath('image'));
    const run = await mediapipe().runVision(this.handle, path, null);
    const detections: Detection[] = (run.result.detections ?? [])
      .map((d) => ({ label: d.label, score: r4(d.score), box: d.box.map(r4) as Detection['box'] }))
      .sort((a, b) => b.score - a.score);
    return {
      output: { detections, count: detections.length, persons: detections.filter((d) => d.label === 'person').length },
      meta: {
        backend: mpBackend(this.delegate, 'ObjectDetector, IMAGE running mode'),
        engineMs: run.inferenceMs,
        loadMs: this.loadMs,
        clock: 'monotonic-native',
        params: {
          task: 'ObjectDetector',
          confidenceThreshold: this.limits.scoreThreshold,
          maxDetections: this.limits.maxDetections,
          detectionPolicy: 'set at load (task creation options)',
          postProcessing: 'inside the MediaPipe task (box decoding, NMS, labels); none in the app',
          inputW: run.width,
          inputH: run.height,
          imageDecode: 'native (Android BitmapFactory ARGB_8888 / iOS UIImage), outside engineMs, inside e2eMs',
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
