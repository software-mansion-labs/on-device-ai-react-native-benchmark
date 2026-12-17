import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput, SmokeInput } from '@bench/harness-ts';
import { cropImage, type Box } from '@bench/vision-pre-post';
import { loadTensorflowModel, type Tensor, type TfliteModel } from 'react-native-fast-tflite';
import { readJpegFile, type ImageBuffer } from '../../image/jpeg';
import { smokeAssetPath } from '../../smokeAssets';
import { TFLITE_TOOL, TFLITE_VERSION, delegatesFor, resolveMode, tfliteBackend, type TfliteMode } from './common';

export interface VisionInput {
  /** Path of a JPEG image; omitted = the bundled smoke image (bench/data/smoke/person-text-09633b5033c39b07.jpg). */
  image?: string;
  /** Optional region of interest, normalised [x1,y1,x2,y2]; the crop is made outside the timer. */
  roi?: Box;
}

/** Same smoke image id as the RNE (A10) and onnxruntime (B4) vision adapters, so results line up. */
export const VISION_SMOKE_ID = 'smoke-textvqa-09633b5033c39b07';

/** Output buffers of one run with the tensor metadata of the same index (`model.outputs`). */
export interface TfliteOutputs {
  buffers: ArrayBuffer[];
  tensors: Tensor[];
}

/**
 * Shared base of the B5 react-native-fast-tflite vision adapters. Mirrors OrtVisionAdapter (B4):
 * - the JPEG is decoded with jpeg-js outside the timer (beforeRun / decodeInput) and cached;
 * - run() = tensor build (resize + normalise, @bench/vision-pre-post, JS, NHWC) + `model.run` + head decode (JS), all
 *   timed;
 * - the only package API used: `loadTensorflowModel({ url: 'file://...' }, delegates)`, `model.inputs` / `outputs` /
 *   `delegates`, `model.run`. The package has no dispose method: unload drops the reference (Nitro frees the
 *   interpreter when the JS object is garbage-collected).
 */
export abstract class TfliteVisionAdapter<O> implements BenchAdapter<VisionInput, O> {
  abstract id: string;
  abstract defaultModelId: string;
  abstract smokeInput: SmokeInput<VisionInput>;
  tool = TFLITE_TOOL;
  toolVersion = TFLITE_VERSION;
  family = 'vision' as const;
  variant = 'onnx' as const;

  protected model: TfliteModel | null = null;
  protected modelRef: ModelRef | null = null;
  private mode: TfliteMode = 'cpu';
  private images = new Map<string, { buf: ImageBuffer; decodeMs: number }>();

  /** Image -> input buffers (timed part 1). */
  protected abstract prepare(img: ImageBuffer): { inputs: ArrayBuffer[]; ctx: unknown; params: Record<string, unknown> };
  /** Outputs -> result (timed part 3). */
  protected abstract decode(out: TfliteOutputs, ctx: unknown, img: ImageBuffer, runOpts: RunOpts): { output: O; params: Record<string, unknown> };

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

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const path = model.path('model');
    if (!path) throw new Error(`manifest entry ${model.id} needs a file with role model (.tflite)`);
    this.mode = resolveMode(opts);
    // The asset loaders read the source with URL(...) (Swift `Data(contentsOf:)`, Kotlin `URL(path).readBytes()`), so a
    // bare path fails; a file:// URL is what the README calls "a local file".
    const url = path.startsWith('file://') ? path : `file://${path}`;
    this.model = await loadTensorflowModel({ url }, delegatesFor(this.mode));
    this.modelRef = model;
  }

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
    if (!this.model || !this.modelRef) throw new Error(`${this.id}: run before load`);
    const { buf, decodeMs } = await this.image(await this.resolvePath(input), input.roi);
    const t0 = Date.now();
    const { inputs, ctx, params: prepParams } = this.prepare(buf);
    const t1 = Date.now();
    const buffers = await this.model.run(inputs);
    const t2 = Date.now();
    const { output, params } = this.decode({ buffers, tensors: this.model.outputs }, ctx, buf, opts);
    const t3 = Date.now();
    return {
      output,
      meta: {
        backend: tfliteBackend(this.mode, this.model),
        engineMs: null,
        params: {
          ...prepParams,
          ...params,
          delegatesRequested: delegatesFor(this.mode),
          delegatesReported: this.model.delegates,
          modelInputs: this.model.inputs,
          modelOutputs: this.model.outputs,
          inputW: buf.width,
          inputH: buf.height,
          roi: input.roi ?? null,
          imageDecode: 'jpeg-js (JS), RGB HWC, untimed',
          imageDecodeMs: decodeMs,
          // JS wall clock of the three timed parts (engineMs stays null: the package reports no timings).
          preprocessMs: t1 - t0,
          modelRunMs: t2 - t1,
          postprocessMs: t3 - t2,
        },
      },
    };
  }

  async unload(): Promise<void> {
    // The package has no unload API; the model is a Nitro HybridObject whose `dispose()` (react-native-nitro-modules
    // 0.37) drops the native state now, so ~HybridTfliteModel (TfLiteInterpreterDelete + delegates) runs without
    // waiting for the JS GC.
    try { (this.model as unknown as { dispose?: () => void } | null)?.dispose?.(); } catch { /* already disposed */ }
    this.model = null;
    this.modelRef = null;
    this.images.clear();
  }
}

/** Rounds to 4 decimals so JSON outputs stay readable. */
export const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
