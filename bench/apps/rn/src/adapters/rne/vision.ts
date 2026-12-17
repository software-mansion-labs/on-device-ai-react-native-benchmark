import { profiler } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput, SmokeInput } from '@bench/harness-ts';
import { cropImage, type Box } from '@bench/vision-pre-post';
import { readJpegFile, type ImageBuffer } from '../../image/jpeg';
import { smokeAssetPath } from '../../smokeAssets';
import { RNE_VERSION, rneBackend } from './common';

export interface VisionInput {
  /** Path of a JPEG image; omitted = the bundled smoke image (bench/data/smoke/person-text-09633b5033c39b07.jpg). */
  image?: string;
  /** Optional region of interest, normalised [x1,y1,x2,y2]; the crop is made outside the timer. */
  roi?: Box;
}

/** Smoke image id shared by all A10 adapters (same picture as the A6 VLM smoke). */
export const VISION_SMOKE_ID = 'smoke-textvqa-09633b5033c39b07';

/**
 * Shared base of the A10 react-native-executorch vision adapters (public CV task API: createObjectDetector,
 * createKeypointDetector, createSemanticSegmenter, createPaddleOcr).
 *
 * - Input is RNE's `cv.ImageBuffer` (RGB, HWC, uint8). RNE has no image file decoder, so the JPEG is decoded
 *   with jpeg-js in `decodeInput` / `beforeRun` (both untimed) and cached; an optional ROI crop is also made there.
 * - RNE preprocesses (resize/letterbox + normalise, native OpenCV ops), runs the .pte, and post-processes
 *   (box decode + scaling in the worklet, NMS in native JSI) on its default worklet runtime; the adapter only maps
 *   the result into @bench/vision-pre-post types.
 * - engineMs = RNE's `profiler` (time spent inside ExecuTorch `execute`, summed over every model executed during
 *   run()); e2eMs from the harness additionally covers pre/post-processing and the worklet hop.
 */
export abstract class RneVisionAdapter<O> implements BenchAdapter<VisionInput, O> {
  abstract id: string;
  abstract defaultModelId: string;
  abstract smokeInput: SmokeInput<VisionInput>;
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'vision' as const;
  variant = 'main' as const;

  protected model: ModelRef | null = null;
  private images = new Map<string, { buf: ImageBuffer; decodeMs: number }>();

  protected abstract create(model: ModelRef): Promise<void>;
  protected abstract infer(img: ImageBuffer, opts?: RunOpts): Promise<{ output: O; params?: Record<string, unknown> }>;
  protected abstract dispose(): void;

  protected requirePath(model: ModelRef, role: string): string {
    const p = model.path(role);
    if (!p) throw new Error(`manifest entry ${model.id} needs a file with role ${role}`);
    return p;
  }

  private async image(path: string, roi?: Box): Promise<{ buf: ImageBuffer; decodeMs: number }> {
    const key = roi ? `${path}#${roi.join(',')}` : path;
    const hit = this.images.get(key);
    if (hit) return hit;
    const t0 = Date.now();
    const full = await readJpegFile(path);
    const buf = roi ? (cropImage(full, roi) as ImageBuffer) : full;
    const entry = { buf, decodeMs: Date.now() - t0 };
    this.images.set(key, entry);
    return entry;
  }

  private async resolvePath(input: VisionInput): Promise<string> {
    return input.image ?? (await smokeAssetPath('image'));
  }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    await this.create(model);
    this.model = model;
  }

  /** Untimed: the smoke input bypasses decodeInput, so decode (and crop) the smoke image here. */
  async beforeRun(): Promise<void> {
    await this.image(await this.resolvePath(this.smokeInput.input), this.smokeInput.input.roi);
  }

  async decodeInput(input: PlanInput): Promise<VisionInput> {
    const payload = (input.payload ?? {}) as Partial<VisionInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    const decoded: VisionInput = { image, roi: payload.roi };
    await this.image(await this.resolvePath(decoded), decoded.roi);
    return decoded;
  }

  async run(input: VisionInput, opts: RunOpts): Promise<RunOutput<O>> {
    if (!this.model) throw new Error(`${this.id}: run before load`);
    const { buf, decodeMs } = await this.image(await this.resolvePath(input), input.roi);
    profiler.reset();
    const { output, params } = await this.infer(buf, opts);
    let engineMs: number | null = null;
    let executeCalls = 0;
    /** Per method of every program run in this call (2026-12-03: a single call near 2000 ms on Vulkan is the driver's time limit). */
    const methods: Record<string, { ms: number; calls: number }> = {};
    try {
      const prof = profiler.get();
      engineMs = 0;
      for (const [prog, ms] of Object.entries(prof)) {
        for (const [name, m] of Object.entries(ms)) {
          engineMs += m.totalMs; executeCalls += m.count;
          methods[`${prog.split('/').pop()}:${name}`] = { ms: Math.round(m.totalMs), calls: m.count };
        }
      }
    } catch { engineMs = null; }
    return {
      output,
      meta: {
        backend: rneBackend(this.model),
        engineMs,
        params: {
          ...params,
          inputW: buf.width,
          inputH: buf.height,
          roi: input.roi ?? null,
          imageDecode: 'jpeg-js (JS), RGB HWC, untimed',
          imageDecodeMs: decodeMs,
          engineMsSource: 'rne profiler (ExecuTorch execute time)',
          executeCalls,
          methods,
        },
      },
    };
  }

  async unload(): Promise<void> {
    this.dispose();
    this.model = null;
    this.images.clear();
  }
}

/** Rounds to 4 decimals so JSON outputs stay readable. */
export const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
