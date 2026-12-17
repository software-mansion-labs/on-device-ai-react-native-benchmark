import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput, SmokeInput } from '@bench/harness-ts';
import { cropImage, type Box } from '@bench/vision-pre-post';
import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import { readJpegFile, type ImageBuffer } from '../../image/jpeg';
import { smokeAssetPath } from '../../smokeAssets';
import {
  ORT_TOOL, ORT_VERSION, executionProviders, ortBackend, probeEpAssignment, resolveMode, sessionOptions,
  type EpAssignment, type OrtMode,
} from './common';

export interface VisionInput {
  /** Path of a JPEG image; omitted = the bundled smoke image (bench/data/smoke/person-text-09633b5033c39b07.jpg). */
  image?: string;
  /** Optional region of interest, normalised [x1,y1,x2,y2]; the crop is made outside the timer. */
  roi?: Box;
}

/** Same smoke image id as the RNE vision adapters (A10), so results line up. */
export const VISION_SMOKE_ID = 'smoke-textvqa-09633b5033c39b07';

/**
 * Shared base of the B4 onnxruntime-react-native vision adapters. Mirrors RneVisionAdapter:
 * - the JPEG is decoded with jpeg-js outside the timer (beforeRun / decodeInput) and cached;
 * - run() = tensor build (resize + normalise, @bench/vision-pre-post, JS) + `session.run` + head decode (JS), all
 *   timed, because RNE's e2e also includes its (native) pre/post-processing;
 * - the only package API used: `InferenceSession.create`, `new Tensor`, `session.run`, `endProfiling`, `release`,
 *   `listSupportedBackends`.
 * The first beforeRun after load also profiles one run in a separate session to find which EP ran which kernel.
 */
export abstract class OrtVisionAdapter<O> implements BenchAdapter<VisionInput, O> {
  abstract id: string;
  abstract defaultModelId: string;
  abstract smokeInput: SmokeInput<VisionInput>;
  tool = ORT_TOOL;
  toolVersion = ORT_VERSION;
  family = 'vision' as const;
  variant = 'onnx' as const;

  /** Fixed values for symbolic input dims (RF-DETR exports batch/height/width as dynamic). */
  protected freeDims?: Record<string, number>;
  protected session: InferenceSession | null = null;
  protected model: ModelRef | null = null;
  private mode: OrtMode = 'cpu';
  private loadOpts: LoadOpts = {};
  private options: InferenceSession.SessionOptions = {};
  private assignment: EpAssignment | null = null;
  private probeError: string | undefined;
  private probed = false;
  private images = new Map<string, { buf: ImageBuffer; decodeMs: number }>();

  /** Image -> feeds (timed part 1). */
  protected abstract prepare(img: ImageBuffer): { feeds: Record<string, Tensor>; ctx: unknown; params: Record<string, unknown> };
  /** Outputs -> result (timed part 3). */
  protected abstract decode(out: InferenceSession.ReturnType, ctx: unknown, img: ImageBuffer, runOpts: RunOpts): { output: O; params: Record<string, unknown> };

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
    if (!path) throw new Error(`manifest entry ${model.id} needs a file with role model (.onnx)`);
    this.mode = resolveMode(opts);
    this.loadOpts = opts;
    this.options = sessionOptions(this.mode, opts, this.freeDims);
    this.session = await InferenceSession.create(path, this.options);
    this.model = model;
    this.assignment = null;
    this.probed = opts.backendProbe === false;
    this.probeError = opts.backendProbe === false ? 'probe disabled by loadOpts.backendProbe' : undefined;
  }

  /** Untimed: decode the smoke image; after a load, profile one run to get the EP assignment. */
  async beforeRun(): Promise<void> {
    const { buf } = await this.image(await this.resolvePath(this.smokeInput.input), this.smokeInput.input.roi);
    await this.probe(buf);
  }

  private async probe(buf: ImageBuffer): Promise<void> {
    if (this.probed || !this.model) return;
    this.probed = true;
    try {
      const { feeds } = this.prepare(buf);
      this.assignment = await probeEpAssignment(this.model.path('model')!, this.options, feeds, this.id.split('/').pop()!);
    } catch (e) {
      this.probeError = String((e as Error)?.message ?? e).slice(0, 300);
    }
  }

  async decodeInput(input: PlanInput): Promise<VisionInput> {
    const payload = (input.payload ?? {}) as Partial<VisionInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    const decoded: VisionInput = { image, roi: payload.roi };
    await this.image(await this.resolvePath(decoded), decoded.roi);
    return decoded;
  }

  async run(input: VisionInput, opts: RunOpts): Promise<RunOutput<O>> {
    if (!this.session || !this.model) throw new Error(`${this.id}: run before load`);
    const { buf, decodeMs } = await this.image(await this.resolvePath(input), input.roi);
    const t0 = Date.now();
    const { feeds, ctx, params: prepParams } = this.prepare(buf);
    const t1 = Date.now();
    const out = await this.session.run(feeds);
    const t2 = Date.now();
    const { output, params } = this.decode(out, ctx, buf, opts);
    const t3 = Date.now();
    const eps = executionProviders(this.mode, this.loadOpts);
    return {
      output,
      meta: {
        backend: ortBackend(this.mode, eps, this.assignment, this.probeError),
        engineMs: null,
        params: {
          ...prepParams,
          ...params,
          executionProvidersRequested: eps,
          executionProviderUsed: this.assignment ? Object.keys(this.assignment.nodes) : null,
          epAssignment: this.assignment ? { nodes: this.assignment.nodes, kernelUs: this.assignment.kernelUs, cpuOps: this.assignment.cpuOps } : null,
          epEvidence: this.assignment ? 'ORT profiler JSON (enableProfiling) of one untimed probe run, args.provider per kernel' : this.probeError ?? null,
          sessionOptions: { ...this.options },
          inputW: buf.width,
          inputH: buf.height,
          roi: input.roi ?? null,
          imageDecode: 'jpeg-js (JS), RGB HWC, untimed',
          imageDecodeMs: decodeMs,
          // JS wall clock of the three timed parts (engineMs stays null: the package reports no timings).
          preprocessMs: t1 - t0,
          sessionRunMs: t2 - t1,
          postprocessMs: t3 - t2,
        },
      },
    };
  }

  async unload(): Promise<void> {
    await this.session?.release();
    this.session = null;
    this.model = null;
    this.images.clear();
  }
}

/** Rounds to 4 decimals so JSON outputs stay readable. */
export const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
