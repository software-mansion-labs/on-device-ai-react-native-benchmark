import { fileModelPath } from 'react-native-sherpa-onnx';
import { createSTT, type SttEngine, type STTInitializeOptions } from 'react-native-sherpa-onnx/stt';
import type { BackendInfo, BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { readWavFile } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { availableProviders, backendFromProbe, modelDir, probeEpAssignment, providerSupport, resolveProvider, SHERPA_THREADS, SHERPA_TOOL, SHERPA_VERSION, sherpaBackend, type SherpaProvider, type SttInput } from './common';

export interface SttOutput {
  text: string;
  audioDurationMs: number;
  /** Processing time divided by audio length. */
  rtf: number;
  tokens: number;
  lang: string;
}

/**
 * B6: sherpa-onnx offline recognizer (`createSTT`) with Whisper base.en int8. `transcribeFile(path)`: the native side
 * reads the 16 kHz WAV itself (a 300 KB file, so the read is a negligible part of the timer), which avoids sending
 * 154k samples as a JS number array over the bridge. Provider per plan step `backend` (`cpu` default, `coreml`, `nnapi`).
 */
export class SherpaSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = `${SHERPA_TOOL}/stt`;
  tool = SHERPA_TOOL;
  toolVersion = SHERPA_VERSION;
  family = 'stt' as const;
  variant = 'onnx' as const;
  defaultModelId = 'whisper-base.en-sherpa-int8';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private stt: SttEngine | null = null;
  private provider: SherpaProvider = 'cpu';
  private backend: BackendInfo | null = null;
  private initOptions: Record<string, unknown> = {};
  private probe: (() => Promise<void>) | null = null;

  async load(model: ModelRef, opts: LoadOpts): Promise<void> {
    this.provider = resolveProvider(opts);
    const dir = modelDir(model, 'encoder');
    const options: STTInitializeOptions = {
      modelPath: fileModelPath(dir),
      modelType: 'whisper',
      preferInt8: true,
      numThreads: SHERPA_THREADS,
      provider: this.provider,
      modelOptions: { whisper: { language: 'en', task: 'transcribe' } },
    };
    this.stt = await createSTT(options);
    this.initOptions = { ...options, modelPath: { type: 'file', path: `<models>/${model.id}` } };
    this.backend = sherpaBackend(this.provider, await availableProviders(), await providerSupport(this.provider));
    const base = this.backend;
    this.probe = opts.backendProbe === false ? null : async () => {
      try {
        const a = await probeEpAssignment(this.provider, this.family, async (providerString) => {
          const e = await createSTT({ ...options, provider: providerString });
          try {
            await e.transcribeFile(await smokeAssetPath('wav'));
          } finally {
            await e.destroy();
          }
        });
        this.backend = backendFromProbe(base, a);
      } catch (e) {
        this.backend = backendFromProbe(base, null, String((e as Error)?.message ?? e));
      }
    };
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async run(input: SttInput, _opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (!this.stt || !this.backend) throw new Error('react-native-sherpa-onnx/stt: run before load');
    const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
    const { durationMs, sampleRate } = await readWavFile(path); // duration only, untimed
    const t0 = performance.now();
    const r = await this.stt.transcribeFile(path);
    const ms = performance.now() - t0;
    return {
      output: { text: r.text.trim(), audioDurationMs: durationMs, rtf: ms / durationMs, tokens: r.tokens.length, lang: r.lang },
      meta: {
        backend: this.backend,
        engineMs: null,
        params: { ...this.initOptions, sampleRate, audioDurationMs: durationMs, api: 'createSTT + SttEngine.transcribeFile(wav path)' },
      },
    };
  }

  /** Untimed: one profiled pass on a second engine for the EP evidence (common.ts probeEpAssignment), once per load. */
  async beforeRun(): Promise<void> {
    const p = this.probe;
    this.probe = null;
    if (p) await p();
  }

  async unload(): Promise<void> {
    await this.stt?.destroy();
    this.stt = null;
  }
}
