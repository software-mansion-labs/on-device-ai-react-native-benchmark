import ReactNativeBlobUtil from 'react-native-blob-util';
import { apple, AppleTranscription } from '@react-native-ai/apple';
import { experimental_transcribe as transcribe } from 'ai';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { parseWav, base64ToBytes } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { APPLE_LOCALE, APPLE_TOOL, APPLE_VERSION, appleBackend } from './common';

export interface SttInput {
  audioPath?: string;
  smoke?: boolean;
}

export interface SttOutput {
  text: string;
  audioDurationMs: number;
  /** Processing time divided by audio length. */
  rtf: number;
  segments: number;
  /** Audio duration the library reported, seconds. */
  libraryDurationS: number | null;
}

type AppleTranscriptionModel = ReturnType<typeof apple.transcriptionModel>;

/**
 * B1: Apple SpeechAnalyzer / SpeechTranscriber (iOS 26) via `experimental_transcribe`. The package takes the
 * whole file (it writes the bytes to a temp file and opens it with AVAudioFile), so the WAV is passed as-is.
 * `prepare()` (in load) checks the locale and triggers the OS asset download if needed.
 */
export class AppleSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = `${APPLE_TOOL}/stt`;
  tool = APPLE_TOOL;
  toolVersion = APPLE_VERSION;
  family = 'stt' as const;
  variant = 'main' as const;
  platforms: Array<'ios' | 'android'> = ['ios'];
  defaultModelId = 'apple-speech-transcriber-system';
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private stt: AppleTranscriptionModel | null = null;
  private model: ModelRef | null = null;

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    if (!AppleTranscription.isAvailable(APPLE_LOCALE)) {
      throw new Error(`AppleTranscription.isAvailable('${APPLE_LOCALE}') = false (SpeechTranscriber not supported on this OS / device / simulator)`);
    }
    const stt = apple.transcriptionModel({ language: APPLE_LOCALE });
    await stt.prepare();
    this.stt = stt;
    this.model = model;
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async run(input: SttInput, _opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (!this.stt || !this.model) throw new Error('apple/stt: run before load');
    const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
    const b64 = (await ReactNativeBlobUtil.fs.readFile(path, 'base64')) as string;
    const wav = parseWav(base64ToBytes(b64));
    const t0 = performance.now();
    const result = await transcribe({ model: this.stt, audio: b64 });
    const ms = performance.now() - t0;
    return {
      output: {
        text: result.text,
        audioDurationMs: wav.durationMs,
        rtf: ms / wav.durationMs,
        segments: result.segments.length,
        libraryDurationS: result.durationInSeconds ?? null,
      },
      meta: {
        backend: appleBackend('Speech SpeechAnalyzer/SpeechTranscriber (timeIndexedTranscriptionWithAlternatives)'),
        engineMs: null,
        params: { language: APPLE_LOCALE, audioDurationMs: wav.durationMs, api: 'ai.experimental_transcribe (whole file)' },
      },
    };
  }

  async unload(): Promise<void> {
    this.stt = null;
    this.model = null;
  }
}
