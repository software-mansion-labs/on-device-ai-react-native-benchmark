import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { smokeAssetPath } from '../../smokeAssets';
import { configForResult, LITERT_TOOL, LITERT_VERSION, loadLlm, releaseLlm, statsMeta, type LoadedLlm } from './common';
import { stripThinkBlocks, thinkingParams, ttftParams } from '../shared';

export interface VlmInput {
  image?: string;
  prompt: string;
  maxNewTokens?: number;
}

export interface VlmOutput {
  text: string;
  raw: string;
  thinking: string;
  modalities: unknown;
}

/**
 * B10: vision through `execute([{ type: 'image', path }, { type: 'text', text }])` on a multimodal `.litertlm` bundle
 * loaded with `multimodal: true` (Gemma 4 E2B: text + vision + audio encoders in one file; the encoders run on the
 * backends the bundle declares, the package resizes the image to <= 1024 px natively inside the call). Thinking off
 * through `thinking: { enabled: false }`. Same image, prompt, sanity as B3 / B9.
 */
export class LitertVlmAdapter implements BenchAdapter<VlmInput, VlmOutput> {
  id = `${LITERT_TOOL}/vlm`;
  tool = LITERT_TOOL;
  toolVersion = LITERT_VERSION;
  family = 'vlm' as const;
  variant = 'main' as const;
  defaultModelId = 'gemma-4-e2b-it-litertlm';
  smokeInput = {
    id: 'smoke-textvqa-09633b5033c39b07',
    input: { prompt: 'What sport is being played in this picture? Answer with one or two words.', maxNewTokens: 64 } as VlmInput,
    sanity: (out: unknown) => {
      const text = (out as VlmOutput)?.text ?? '';
      return { pass: /hockey|ice/i.test(text), note: text.slice(0, 80) };
    },
  };

  private loaded: LoadedLlm | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.loaded = await loadLlm(model, opts, { multimodal: true });
  }

  async beforeRun(): Promise<void> {
    this.loaded?.llm.resetConversation();
  }

  decodeInput(input: PlanInput): VlmInput {
    const payload = (input.payload ?? {}) as Partial<VlmInput>;
    const image = (payload.image ?? input.uri)?.replace(/^file:\/\//, '');
    return { image, prompt: input.text ?? payload.prompt ?? input.id, maxNewTokens: payload.maxNewTokens };
  }

  async run(input: VlmInput, opts: RunOpts): Promise<RunOutput<VlmOutput>> {
    if (!this.loaded) throw new Error(`${this.id}: run before load`);
    const { llm, config } = this.loaded;
    const path = input.image ?? (await smokeAssetPath('image'));
    const options = { maxOutputTokens: input.maxNewTokens ?? 64, thinking: config.thinking };
    let text = '';
    let thinking = '';
    const raw = await llm.executeWithEvents(
      [{ type: 'image', path }, { type: 'text', text: input.prompt }],
      (event) => {
        if (event.type === 'token') {
          if (event.text) {
            text += event.text;
            opts.onPartial?.(event.text);
          }
        } else if (event.type === 'thinking') thinking += event.text;
      },
      options,
    );
    const st = statsMeta(llm);
    const strip = stripThinkBlocks(text || raw);
    return {
      output: { text: strip.text, raw, thinking, modalities: llm.getModelInfo()?.modalities ?? null },
      meta: {
        backend: this.loaded.backend,
        engineMs: st.engineMs,
        tokens: st.tokens,
        params: {
          api: 'loadModel(path, { multimodal: true }) + executeWithEvents([{type:"image", path}, {type:"text"}])',
          image: 'smoke JPEG file path; decoded + resized natively inside the timed call',
          config: configForResult(config),
          executeOptions: options,
          libraryStats: st.stats,
          ...this.loaded.facts,
          ...thinkingParams(config.thinking?.enabled ? 'on' : 'off:api', strip, st.tokens?.out != null, 'LiteRT-LM ExecuteOptions/LLMConfig thinking: { enabled } (bundle chat template enable_thinking)'),
          ...ttftParams('stream'),
        },
      },
    };
  }

  async unload(): Promise<void> {
    await releaseLlm(this.loaded);
    this.loaded = null;
  }
}
