import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '../types';

/**
 * Null adapter: no library, no model. Used by A2 to prove the harness end to end
 * (download of a tiny manifest file, timing, JSON writing, schema validity).
 */
export class DummyEchoAdapter implements BenchAdapter<string, string> {
  id = 'dummy/llm';
  tool = 'dummy';
  toolVersion = '0.0.0';
  family = 'llm' as const;
  variant = 'main' as const;
  defaultModelId = 'dummy-echo';
  smokeInput = {
    id: 'smoke-echo',
    input: 'hello bench',
    sanity: (out: unknown) => typeof out === 'string' && out.includes('hello bench'),
  };
  private model: ModelRef | null = null;

  constructor(private readonly delayMs = 5) {}

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    await new Promise((r) => setTimeout(r, this.delayMs));
    this.model = model;
  }

  decodeInput(input: PlanInput): string {
    return input.text ?? input.id;
  }

  async run(input: string, opts: RunOpts): Promise<RunOutput<string>> {
    if (!this.model) throw new Error('dummy: run before load');
    await new Promise((r) => setTimeout(r, this.delayMs));
    opts.onPartial?.('echo:');
    await new Promise((r) => setTimeout(r, this.delayMs));
    const output = `echo: ${input}`;
    return {
      output,
      meta: {
        backend: { kind: 'cpu', threads: 1, evidence: 'config', detail: 'dummy adapter' },
        tokens: { in: input.split(/\s+/).length, out: output.split(/\s+/).length, source: 'estimate' },
        params: { delayMs: this.delayMs },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}
