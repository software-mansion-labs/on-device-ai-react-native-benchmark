import ReactNativeBlobUtil from 'react-native-blob-util';
import { RunAnywhere, type Audio } from '@runanywhere/core';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { CATEGORY, FRAMEWORK, loadRegisteredModel, modelFiles, RA_TOOL, RA_VERSION, raBackend } from './common';
import { getBenchRoot } from '@bench/harness-ts/rn';

export interface TtsInput {
  text: string;
  voice?: string;
  speed?: number;
}

export interface TtsOutput {
  wavPath: string;
  sampleRate: number;
  format: string;
  audioDurationMs: number;
  rtf: number;
  voices: unknown[];
}

const SMOKE_SENTENCE = 'The quick brown fox jumps over the lazy dog near the river bank.';

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return globalThis.btoa(bin);
}

/**
 * B12: `RunAnywhere.tts.synthesize(text, { format: 'wav' })` on the ONNX backend (sherpa-onnx offline TTS). The backend
 * creates only VITS/Piper voices: the B6 Kokoro directory is loaded as VITS and sherpa-onnx exits the process, so the
 * model is the sherpa-onnx Piper voice `piper-en_US-lessac-medium-sherpa` (one tar.bz2, registered as an archive and
 * extracted by the SDK). The returned bytes are written after the timer.
 */
export class RunAnywhereTtsAdapter implements BenchAdapter<TtsInput, TtsOutput> {
  id = `${RA_TOOL}/tts`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'tts' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'piper-en_US-lessac-medium-sherpa';
  smokeInput = {
    id: 'smoke-tts-sentence',
    input: { text: SMOKE_SENTENCE } as TtsInput,
    sanity: (out: unknown) => {
      const o = out as TtsOutput;
      return { pass: (o?.audioDurationMs ?? 0) > 1000, note: `${o?.audioDurationMs?.toFixed(0)} ms audio, ${o?.sampleRate} Hz, ${o?.wavPath}` };
    },
  };

  private modelId: string | null = null;
  private facts: Record<string, unknown> = {};
  private voices: unknown[] = [];
  // C7: under the resolved bench root (Android external files dir when the driver uses it), pulled with the results.
  private get outDir() { return `${getBenchRoot()}/results/tts-audio`; }

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    const id = `bench-${model.id}`;
    this.facts = await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.speechSynthesis, framework: FRAMEWORK.onnx, files: modelFiles(model) }, model);
    this.modelId = id;
    this.voices = await RunAnywhere.tts.voices().catch((e) => [`voices() failed: ${e instanceof Error ? e.message : String(e)}`]);
    await ReactNativeBlobUtil.fs.mkdir(this.outDir).catch(() => {});
  }

  decodeInput(input: PlanInput): TtsInput {
    const payload = (input.payload ?? {}) as Partial<TtsInput>;
    return { text: input.text ?? payload.text ?? input.id, voice: payload.voice, speed: payload.speed };
  }

  async run(input: TtsInput, _opts: RunOpts): Promise<RunOutput<TtsOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    const options = { format: 'wav' as const, speed: input.speed ?? 1, ...(input.voice ? { voice: input.voice } : {}) };
    const t0 = performance.now();
    const audio: Audio = await RunAnywhere.tts.synthesize(input.text, options);
    const ms = performance.now() - t0;
    const wavPath = `${this.outDir}/${this.id.replace(/\//g, '_')}-${Date.now()}.${audio.format}`;
    await ReactNativeBlobUtil.fs.writeFile(wavPath, bytesToBase64(audio.data), 'base64');
    return {
      output: { wavPath, sampleRate: audio.sampleRate, format: audio.format, audioDurationMs: audio.durationMs, rtf: ms / Math.max(1, audio.durationMs), voices: this.voices },
      meta: {
        backend: raBackend('ONNX backend (sherpa-onnx TTS)'),
        engineMs: null,
        params: { api: 'tts.synthesize(text, { format: "wav" })', options, textChars: input.text.length, ...this.facts },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.modelId) await RunAnywhere.models.unload(this.modelId);
    this.modelId = null;
  }
}
