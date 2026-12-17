import type { LLMChatSession } from 'react-native-executorch';
import type { LoadOpts, ModelRef } from '@bench/harness-ts';
import { llmModelPaths } from './common';
import { logitsSizeOf } from './structured';
import { RneToolsLenientAdapter, type ToolsInput } from './tools';
import {
  TOOL_GRAMMAR_LIMITS,
  prepareToolCallGrammar,
  prepareToolGrammarTokens,
  readToolGrammarRun,
  toolCallConstraints,
  toolCallSchema,
} from './grammar/toolCall';

type LLMGenerationConfig = NonNullable<Parameters<LLMChatSession['sendMessage']>[2]>;

let grammarRun = 0;

/**
 * Tool calling on react-native-executorch with a grammar on the call (2026-12-01): the tolerant-parser adapter
 * (same prompt, tools in the chat template, greedy decoding, stop pattern, one turn) plus an app-side grammar on
 * `SamplingConfig.constraints` that switches on when the model emits `<tool_call>` and keeps the call a
 * `{"name": <declared tool>, "arguments": <object of its JSON Schema>}` object, closed by `</tool_call>`. This is the
 * lazy grammar llama.cpp builds for the same format and llama.rn passes to its sampler; the library ships none.
 * It cannot make the model start a call (an answer in prose stays prose) and a call written without the
 * `<tool_call>` tag is not constrained. A tool list the compiler cannot express runs without the grammar and says so
 * in `params.grammar`.
 */
export class RneToolsGrammarAdapter extends RneToolsLenientAdapter {
  id = 'react-native-executorch/tools-grammar';
  protected parserNote =
    'adapter: tolerant Qwen parser + QWEN_TOOL_STOP_REGEX of the RNE example app (as react-native-executorch/tools-lenient); calls constrained by an app-side lazy grammar on SamplingConfig.constraints';

  private tokenizerPath = '';
  private tokenFacts: Record<string, unknown> = {};
  /** Grammar of the tool list of the next run: its key when compiled, the error text when it could not be. */
  private grammar: { toolsKey: string; key: string | null; facts: Record<string, unknown> } | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    await super.load(model, opts);
    const { tokenizerPath } = llmModelPaths(model);
    const t0 = performance.now();
    const facts = await prepareToolGrammarTokens(tokenizerPath, logitsSizeOf(model));
    this.tokenizerPath = tokenizerPath;
    this.tokenFacts = { ...facts, tokenTablePrepareMs: Math.round(performance.now() - t0) };
    this.grammar = null;
  }

  /** Compiles the grammar of the input's tool list (the smoke tool when there is none); outside the timed run. */
  private async prepareGrammar(input?: ToolsInput): Promise<void> {
    const signatures = this.tools(input?.tools).map((tool) => ({ name: tool.function.name, parameters: tool.function.parameters as Record<string, unknown> }));
    const toolsKey = JSON.stringify(signatures);
    if (this.grammar?.toolsKey === toolsKey) return;
    const key = JSON.stringify(toolCallSchema(signatures));
    const t0 = performance.now();
    try {
      const facts = await prepareToolCallGrammar(key);
      this.grammar = { toolsKey, key, facts: { applied: true, ...facts, grammarPrepareMs: Math.round(performance.now() - t0) } };
    } catch (error) {
      this.grammar = { toolsKey, key: null, facts: { applied: false, error: String((error as Error)?.message ?? error) } };
    }
  }

  async beforeRun(input?: ToolsInput): Promise<void> {
    await super.beforeRun(input);
    if (this.model) await this.prepareGrammar(input);
  }

  protected async prepareRun(input: ToolsInput) {
    await this.prepareGrammar(input); // a no-op after beforeRun
    const grammar = this.grammar!;
    const shared = { limits: TOOL_GRAMMAR_LIMITS, lazy: true, trigger: '<tool_call>', ...this.tokenFacts };
    if (!grammar.key) return { params: { constrainedDecoding: false, grammar: { ...grammar.facts, ...shared } } };
    const runKey = `tools-${++grammarRun}`;
    const genConfig: Partial<LLMGenerationConfig> = { constraints: toolCallConstraints(this.tokenizerPath, grammar.key, runKey) };
    return {
      genConfig,
      params: { constrainedDecoding: true },
      finish: async () => ({ grammar: { ...grammar.facts, ...shared, ...(await readToolGrammarRun(runKey)) } }),
    };
  }
}
