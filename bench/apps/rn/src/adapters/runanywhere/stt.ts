import { AudioInputs, RunAnywhere, type Transcription } from '@runanywhere/core';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { base64ToBytes, parseWav } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { CATEGORY, FRAMEWORK, loadRegisteredModel, modelFiles, RA_TOOL, RA_VERSION, raBackend } from './common';

export interface SttInput {
  audioPath?: string;
  smoke?: boolean;
}

export interface SttOutput {
  text: string;
  audioDurationMs: number;
  rtf: number;
  language: string | null;
  libraryDurationMs: number;
}

/**
 * B12: `RunAnywhere.stt.transcribe(AudioInputs.wav(bytes, 16000), { language: 'en' })` on the ONNX backend (sherpa-onnx
 * offline Whisper). The model is the sherpa-onnx Whisper base.en int8 directory of B6 (encoder, decoder, tokens); the
 * sherpa backend finds encoder / decoder by name ("Found encoder candidate") and expects `tokens.txt`.
 */
export class RunAnywhereSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = `${RA_TOOL}/stt`;
  tool = RA_TOOL;
  toolVersion = RA_VERSION;
  family = 'stt' as const;
  variant = 'main' as const;
  /** The SDK downloads its models itself (it takes no local files), so the harness does not fetch a second copy. */
  managesOwnModelFiles = true;
  defaultModelId = 'whisper-base.en-sherpa-int8';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private modelId: string | null = null;
  private facts: Record<string, unknown> = {};

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    // Registered as framework ONNX by default (Android: the ONNX backend routes Whisper to its sherpa-onnx code). On iOS
    // that registration fails at load ("no manifest .json found in .../Models/ONNX/<id>", 2026-12-14), so a plan can
    // ask for the SDK's separate Sherpa framework id with `loadOpts.framework: 'sherpa'` (own registry id: the SDK keeps
    // registrations and their download directories per id).
    const sherpa = (_opts as { framework?: unknown }).framework === 'sherpa';
    const id = sherpa ? `bench-${model.id}-sherpa` : `bench-${model.id}`;
    this.facts = { registeredFramework: sherpa ? 'SHERPA (23)' : 'ONNX (1)', ...(await loadRegisteredModel({ id, name: model.manifest.name, category: CATEGORY.speechRecognition, framework: sherpa ? FRAMEWORK.sherpa : FRAMEWORK.onnx, files: modelFiles(model) }, model)) };
    this.modelId = id;
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async run(input: SttInput, _opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (!this.modelId) throw new Error(`${this.id}: run before load`);
    const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
    // Untimed: read the WAV bytes. `AudioInputs.file(path)` fails on Android ("STTTranscriptionRequest audio file_uri
    // requires a platform adapter"), so the bytes go in as `AudioInputs.wav(bytes, sampleRate)`.
    const bytes = base64ToBytes((await ReactNativeBlobUtil.fs.readFile(path, 'base64')) as string);
    const { durationMs, sampleRate } = parseWav(bytes);
    const t0 = performance.now();
    const r: Transcription = await RunAnywhere.stt.transcribe(AudioInputs.wav(bytes, sampleRate), { language: 'en' });
    const ms = performance.now() - t0;
    return {
      output: { text: r.text.trim(), audioDurationMs: durationMs, rtf: ms / durationMs, language: r.language ?? null, libraryDurationMs: r.durationMs },
      meta: {
        backend: raBackend('ONNX backend (sherpa-onnx Whisper)'),
        engineMs: null,
        params: { api: 'stt.transcribe(AudioInputs.wav(bytes, sampleRate), { language })', sampleRate, audioDurationMs: durationMs, ...this.facts },
      },
    };
  }

  async unload(): Promise<void> {
    if (this.modelId) await RunAnywhere.models.unload(this.modelId);
    this.modelId = null;
  }
}
