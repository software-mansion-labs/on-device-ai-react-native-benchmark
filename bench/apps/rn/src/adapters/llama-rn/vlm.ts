import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { smokeAssetPath } from '../../smokeAssets';
import {
  BASE_COMPLETION, contextParamsForResult, finishReason, offloadedLayers, LLAMA_RN_TOOL, LLAMA_RN_VERSION, loadLlama, releaseLlama, timingMeta, type LoadedLlama,
} from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface VlmInput {
  /** Path of a JPEG image; omitted = the bundled smoke image. */
  image?: string;
  prompt: string;
  maxNewTokens?: number;
}

export interface VlmOutput {
  text: string;
  finishReason: string;
  /** What `getMultimodalSupport()` returned after `initMultimodal`. */
  support: { vision: boolean; audio: boolean };
}

/**
 * B3: llama.rn vision-language (Gemma 4 E2B GGUF + mmproj): `initLlama` (ctx_shift off, as the README requires
 * for multimodal) then `initMultimodal({ path: mmproj, use_gpu })`, and a chat message with
 * `[{ type: 'image_url', image_url: { url: 'file://...' } }, { type: 'text' }]`. llama.rn decodes the JPEG
 * natively (stb_image in mtmd), so unlike RNE no JS decoding is needed: the run time includes decode + encode.
 * mmproj init is part of load. Same image, prompt and sanity as RneVlmAdapter.
 */
export class LlamaRnVlmAdapter implements BenchAdapter<VlmInput, VlmOutput> {
  id = `${LLAMA_RN_TOOL}/vlm`;
  tool = LLAMA_RN_TOOL;
  toolVersion = LLAMA_RN_VERSION;
  family = 'vlm' as const;
  variant = 'main' as const;
  defaultModelId = 'gemma-4-e2b-it-qat-gguf-q4_0';
  smokeInput = {
    id: 'smoke-textvqa-09633b5033c39b07',
    input: { prompt: 'What sport is being played in this picture? Answer with one or two words.', maxNewTokens: 16 } as VlmInput,
    sanity: (out: unknown) => {
      const text = (out as VlmOutput)?.text ?? '';
      return { pass: /hockey|ice/i.test(text), note: text.slice(0, 80) };
    },
  };

  private loaded: LoadedLlama | null = null;
  private support: VlmOutput['support'] = { vision: false, audio: false };
  private mmprojInitMs = 0;
  private mmprojGpu = false;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const mmproj = model.path('mmproj');
    if (!mmproj) throw new Error(`manifest entry ${model.id} needs a file with role mmproj`);
    this.loaded = await loadLlama(model, opts, { n_ctx: 4096, ctx_shift: false });
    // mmproj on the GPU only if the text model really got GPU layers. On the iOS simulator llama.rn attaches the
    // simulator Metal device (context.gpu = true) but offloads 0 layers; initMultimodal({ use_gpu: true }) then
    // uploads the CLIP tensors to it and the process dies with SIGTRAP in _xpc_shmem_create_with_prot
    // (MTLSimDevice newBufferWithLength) instead of returning an error.
    const off = offloadedLayers(this.loaded.initLog);
    this.mmprojGpu = this.loaded.mode === 'gpu' && this.loaded.backend.kind !== 'cpu' && (off == null || off.n > 0);
    const t0 = performance.now();
    const ok = await this.loaded.ctx.initMultimodal({ path: mmproj, use_gpu: this.mmprojGpu });
    this.mmprojInitMs = performance.now() - t0;
    if (!ok) throw new Error('llama.rn/vlm: initMultimodal returned false');
    this.support = await this.loaded.ctx.getMultimodalSupport();
  }

  async beforeRun(): Promise<void> {
    await this.loaded?.ctx.clearCache(false);
  }

  decodeInput(input: PlanInput): VlmInput {
    const payload = (input.payload ?? {}) as Partial<VlmInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    return { image, prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: VlmInput, opts: RunOpts): Promise<RunOutput<VlmOutput>> {
    if (!this.loaded) throw new Error('llama.rn/vlm: run before load');
    const path = input.image ?? (await smokeAssetPath('image'));
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `file://${path}` } },
          { type: 'text', text: input.prompt },
        ],
      },
    ];
    const params = { ...BASE_COMPLETION, n_predict: input.maxNewTokens ?? 64 };
    const r = await this.loaded.ctx.completion({ ...params, messages }, (d) => opts.onPartial?.(d.token));
    const strip = stripThinkBlocks(r.content || r.text);
    return {
      output: { text: strip.text, finishReason: finishReason(r), support: this.support },
      meta: {
        backend: this.loaded.backend,
        ...timingMeta(r),
        params: {
          ...params,
          ...contextParamsForResult(this.loaded),
          mmproj: { use_gpu: this.mmprojGpu, initMsInLoad: this.mmprojInitMs },
          imageDecode: 'native (llama.rn mtmd), inside run',
          api: 'LlamaContext.initMultimodal + completion({messages:[image_url,text]})',
          ...thinkingParams('off:api', strip, true, 'llama.rn completion({ enable_thinking: false }) -> chat template kwarg'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.loaded) await this.loaded.ctx.releaseMultimodal().catch(() => {});
    await releaseLlama(this.loaded);
    this.loaded = null;
  }
}
