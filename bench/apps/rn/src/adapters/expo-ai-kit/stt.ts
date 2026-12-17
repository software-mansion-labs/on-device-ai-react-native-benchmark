import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {
  getSpeechPermissionsAsync,
  getSpeechRecognitionAvailability,
  prepareSpeechRecognition,
  requestSpeechPermissionsAsync,
  transcribe,
} from 'expo-ai-kit';
import type { BenchAdapter, LoadOpts, ModelRef, PlanInput, RunOpts, RunOutput } from '@bench/harness-ts';
import { parseWav, base64ToBytes } from '../../audio/wav';
import { SMOKE_TRANSCRIPT_WORD, smokeAssetPath } from '../../smokeAssets';
import { AIKIT_TOOL, AIKIT_VERSION, perPlatform, systemBackend } from './common';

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
  language: string | null;
}

const LOCALE = 'en-US';
const ENGINE = Platform.OS === 'ios' ? 'Speech SpeechAnalyzer/SpeechTranscriber' : 'ML Kit GenAI Speech Recognition';

/**
 * B7: `transcribe({ audio: { uri } })` on a WAV file. iOS 26+: SpeechAnalyzer (faster than real time, timestamped
 * segments). Android 12+: ML Kit GenAI speech recognition, which the package feeds through a pipe at REAL-TIME rate
 * (README: "processes file audio at real-time rate"), so e2e ~= audio length by design; it also needs RECORD_AUDIO
 * even for files (granted with `adb shell pm grant` before headless runs). Mode (basic / advanced = Gemini Nano) is
 * chosen natively and not returned.
 */
export class AikitSttAdapter implements BenchAdapter<SttInput, SttOutput> {
  id = `${AIKIT_TOOL}/stt`;
  tool = AIKIT_TOOL;
  toolVersion = AIKIT_VERSION;
  family = 'stt' as const;
  variant = 'native' as const;
  defaultModelId = perPlatform('apple-speech-transcriber-system', 'mlkit-genai-speech-recognition-system');
  smokeInput = {
    id: 'smoke-librispeech-1188-133604-0022',
    input: { smoke: true } as SttInput,
    sanity: (out: unknown) => {
      const text = (out as SttOutput)?.text ?? '';
      return { pass: text.toLowerCase().includes(SMOKE_TRANSCRIPT_WORD), note: text.slice(0, 120) };
    },
  };

  private model: ModelRef | null = null;
  private availability = '';

  async load(model: ModelRef, _opts: LoadOpts): Promise<void> {
    let a = await getSpeechRecognitionAvailability({ locale: LOCALE });
    if (a.status === 'unavailable') throw new Error(`getSpeechRecognitionAvailability('${LOCALE}') = unavailable (${a.reason})`);
    if (a.status !== 'available') {
      await prepareSpeechRecognition({ locale: LOCALE });
      a = await getSpeechRecognitionAvailability({ locale: LOCALE });
    }
    this.availability = a.status;
    if (Platform.OS === 'android') {
      const p = await getSpeechPermissionsAsync();
      if (!p.granted) {
        const r = await requestSpeechPermissionsAsync();
        if (!r.granted) throw new Error('RECORD_AUDIO not granted (the ML Kit speech engine requires it even for file input)');
      }
    }
    this.model = model;
  }

  decodeInput(input: PlanInput): SttInput {
    return { audioPath: input.uri?.replace(/^file:\/\//, ''), ...((input.payload as Partial<SttInput>) ?? {}) };
  }

  async run(input: SttInput, _opts: RunOpts): Promise<RunOutput<SttOutput>> {
    if (!this.model) throw new Error(`${this.id}: run before load`);
    const path = input.smoke || !input.audioPath ? await smokeAssetPath('wav') : input.audioPath;
    // Untimed by the package call below only in the sense that the WAV header is read for the duration; the harness
    // e2e covers it too (one small file read).
    const wav = parseWav(base64ToBytes((await ReactNativeBlobUtil.fs.readFile(path, 'base64')) as string));
    const t0 = performance.now();
    const result = await transcribe({ audio: { uri: `file://${path}` }, locale: LOCALE });
    const ms = performance.now() - t0;
    return {
      output: {
        text: result.text,
        audioDurationMs: wav.durationMs,
        rtf: ms / wav.durationMs,
        segments: result.segments.length,
        libraryDurationS: result.durationSeconds ?? null,
        language: result.language ?? null,
      },
      meta: {
        backend: systemBackend(ENGINE),
        engineMs: null,
        params: { locale: LOCALE, availability: this.availability, audioDurationMs: wav.durationMs, api: 'transcribe({ audio: { uri } }) whole file' },
      },
    };
  }

  async unload(): Promise<void> {
    this.model = null;
  }
}
