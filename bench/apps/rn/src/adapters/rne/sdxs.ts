import { createSdxsTextToImage, profiler, type SdxsTextToImage } from 'react-native-executorch';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { RNE_VERSION, rneBackend } from './common';
import { byteStats, type ByteStats } from './outputStats';

export interface SdxsInput {
  prompt: string;
  seed?: number;
}

export interface SdxsOutput {
  width: number;
  height: number;
  format: string;
  stats: ByteStats;
}

const SMOKE_PROMPT = 'a red bicycle leaning against a white wall, photo';
/** Fixed latent seed: the same prompt then gives the same image, so a changed checksum means a changed computation. */
export const SDXS_SEED = 20261203;

/**
 * SDXS 512 (DreamShaper) single-step text-to-image through `createSdxsTextToImage` (RNE 0.11.1). Added 2026-12-03
 * for the Vulkan time-limit checks; not a measured system. The image is not stored, only its statistics and checksum.
 */
export class RneSdxsAdapter implements BenchAdapter<SdxsInput, SdxsOutput> {
  id = 'react-native-executorch/sdxs-text-to-image';
  tool = 'react-native-executorch';
  toolVersion = RNE_VERSION;
  family = 'vision' as const;
  variant = 'main' as const;
  defaultModelId = 'sdxs-512-dreamshaper-rne-vulkan-fp16';
  smokeInput = {
    id: 'smoke-sdxs-prompt',
    input: { prompt: SMOKE_PROMPT } as SdxsInput,
    sanity: (out: unknown) => {
      const o = out as SdxsOutput;
      return { pass: o?.width === 512 && (o?.stats?.std ?? 0) > 5, note: `${o?.width}x${o?.height}, mean ${o?.stats?.mean}, std ${o?.stats?.std}` };
    },
  };

  private runner: SdxsTextToImage | null = null;
  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const modelPath = model.path('model');
    const tokenizerPath = model.path('tokenizer');
    if (!modelPath || !tokenizerPath) throw new Error(`manifest entry ${model.id} needs roles model, tokenizer`);
    this.runner = await createSdxsTextToImage({ modelPath, tokenizerPath });
    this.model = model;
  }

  decodeInput(input: PlanInput): SdxsInput {
    const payload = (input.payload ?? {}) as Partial<SdxsInput>;
    return { prompt: input.text ?? payload.prompt ?? SMOKE_PROMPT, seed: payload.seed };
  }

  async run(input: SdxsInput, _opts: RunOpts): Promise<RunOutput<SdxsOutput>> {
    if (!this.runner || !this.model) throw new Error('rne/sdxs: run before load');
    const seed = input.seed ?? SDXS_SEED;
    profiler.reset();
    const img = await this.runner.generate(input.prompt, seed);
    let engineMs: number | null = null;
    const methods: Record<string, { ms: number; calls: number }> = {};
    try {
      engineMs = 0;
      for (const ms of Object.values(profiler.get())) {
        for (const [name, m] of Object.entries(ms)) {
          engineMs += m.totalMs;
          methods[name] = { ms: Math.round((methods[name]?.ms ?? 0) + m.totalMs), calls: (methods[name]?.calls ?? 0) + m.count };
        }
      }
    } catch { engineMs = null; }
    return {
      output: { width: img.width, height: img.height, format: img.format, stats: byteStats(img.data) },
      meta: {
        backend: rneBackend(this.model),
        engineMs,
        params: { seed, promptChars: input.prompt.length, methods, engineMsSource: 'rne profiler (ExecuTorch execute time)', api: 'createSdxsTextToImage().generate' },
      },
    };
  }

  async unload(): Promise<void> {
    this.runner?.dispose();
    this.runner = null;
    this.model = null;
  }
}
