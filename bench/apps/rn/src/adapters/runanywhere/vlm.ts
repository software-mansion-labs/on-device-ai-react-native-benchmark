import { ImageInputs, RunAnywhere, type GenerationEvent, type GenerationResult, type LlmOptions } from '@runanywhere/core';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { smokeAssetPath } from '../../smokeAssets';
import { CATEGORY, drain, ensureSdk, FRAMEWORK, GREEDY, loadRegisteredModel, modelFiles, RA_TOOL, RA_VERSION, raBackend, reasoning } from './common';
import { registryId } from './llm';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface VlmInput {
  image?: string;
  prompt: string;
  maxNewTokens?: number;
}

export interface VlmOutput {
  text: string;
  raw: string;
}

/**
 * B12: `RunAnywhere.vlm.generateStream(ImageInputs.file(path), prompt, options)` on the llama.cpp backend. The model is
 * a multi-file registration (GGUF + mmproj); commons resolves the projector from the file list ("Resolved mmproj").
 * Simulator / emulator only (Gemma 4 E2B GGUF does not fit the phones, B3 g). Same image, prompt, sanity as B3 / B9 / B10.
 */
export class RunAnywhereVlmAdapter implements BenchAdapter<VlmInput, VlmOutput> {
  id = `${RA_TOOL}/vlm`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'vlm' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'gemma-4-e2b-it-qat-gguf-q4_0';
  smokeInput = {
    id: 'smoke-textvqa-09633b5033c39b07',
    input: { prompt: 'What sport is being played in this picture? Answer with one or two words.', maxNewTokens: 64 } as VlmInput,
    sanity: (out: unknown) => {
      const text = (out as VlmOutput)?.text ?? '';
      return { pass: /hockey|ice/i.test(text), note: text.slice(0, 80) };
    },
  };

  private modelId: string | null = null;
  private options: LlmOptions = {};
  private facts: Record<string, unknown> = {};

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    const id = registryId(model);
    // `loadOpts.purgeSdkStorageFirst`: an interrupted download leaves a partial copy in the SDK's storage that the SDK
    // neither resumes nor counts as free space (Galaxy S23, 2026-12-14: a 4.3 GB download cut by the smoke timeout, then
    // "Not enough storage to download this model"). Delete the model's files and the SDK's temp files before loading.
    let purge: Record<string, unknown> | null = null;
    if ((opts as { purgeSdkStorageFirst?: unknown }).purgeSdkStorageFirst === true) {
      await ensureSdk();
      const step = async (name: string, fn: () => Promise<unknown>) => {
        try {
          await fn();
          return `${name}: ok`;
        } catch (e) {
          return `${name}: ${e instanceof Error ? e.message : String(e)}`;
        }
      };
      const before = await RunAnywhere.storage.info().catch(() => null);
      const steps = [await step('models.delete', () => RunAnywhere.models.delete(id)), await step('storage.cleanTempFiles', () => RunAnywhere.storage.cleanTempFiles()), await step('storage.clearCache', () => RunAnywhere.storage.clearCache())];
      purge = { steps, before, after: await RunAnywhere.storage.info().catch(() => null) };
    }
    this.purge = purge;
    try {
      this.facts = await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.multimodal, framework: FRAMEWORK.llamaCpp, files: modelFiles(model) }, model);
    } catch (e) {
      if (!purge) throw e;
      throw new Error(`${e instanceof Error ? e.message : String(e)} | purgeSdkStorageFirst: ${JSON.stringify(purge).slice(0, 600)}`);
    }
    this.modelId = id;
    this.options = { ...GREEDY, model: id, reasoning: reasoning(opts) };
    this.deleteAfter = (opts as { deleteModelAfter?: unknown }).deleteModelAfter === true;
    this.facts = { ...this.facts, deleteModelAfter: this.deleteAfter, purgeSdkStorageFirst: this.purge };
  }

  /** `loadOpts.deleteModelAfter`: remove the SDK's downloaded copy at unload (`models.delete`), for phones short of storage. */
  private deleteAfter = false;
  private purge: Record<string, unknown> | null = null;

  decodeInput(input: PlanInput): VlmInput {
    const payload = (input.payload ?? {}) as Partial<VlmInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    return { image, prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: VlmInput, opts: RunOpts): Promise<RunOutput<VlmOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    const path = input.image ?? (await smokeAssetPath('image'));
    const options: LlmOptions = { ...this.options, maxOutputTokens: input.maxNewTokens ?? 64 };
    let text = '';
    let result: GenerationResult | null = null;
    let failure: unknown = null;
    await drain<GenerationEvent>(RunAnywhere.vlm.generateStream(ImageInputs.file(path), input.prompt, options), (ev) => {
      if (ev.type === 'token' && ev.text) {
        text += ev.text;
        opts.onPartial?.(ev.text);
      } else if (ev.type === 'completed') result = ev.result;
      else if (ev.type === 'failed') failure = ev.error;
    });
    if (failure) throw failure;
    const r = result as GenerationResult | null;
    const strip = stripThinkBlocks(r?.text || text);
    return {
      output: { text: strip.text, raw: text },
      meta: {
        backend: raBackend('llama.cpp backend (mtmd)', r ?? undefined),
        engineMs: null,
        tokens: r ? { in: r.inputTokens || null, out: r.outputTokens || null, source: 'library' } : undefined,
        params: {
          api: 'vlm.generateStream(ImageInputs.file(path), prompt, LlmOptions)', image: 'smoke JPEG file path, decoded natively inside the timed call', options, ...this.facts,
          ...thinkingParams('n/a', strip, !!r?.outputTokens, 'Gemma 4 (not Qwen3); LlmOptions.reasoning.mode off is passed'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.modelId) {
      await RunAnywhere.models.unload(this.modelId);
      if (this.deleteAfter) {
        try {
          await RunAnywhere.models.delete(this.modelId);
          console.log(`[bench] runanywhere/vlm: deleted the SDK copy of ${this.modelId}`);
        } catch (e) {
          console.warn(`[bench] runanywhere/vlm: models.delete(${this.modelId}) failed: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
    this.modelId = null;
  }
}
