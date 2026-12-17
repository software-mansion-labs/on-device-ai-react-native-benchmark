import { Platform } from 'react-native';
import { RunAnywhere, type GenerationResult, type LlmOptions } from '@runanywhere/core';
import { LlamaCPP } from '@runanywhere/llamacpp';
import type { BackendInfo, BackendKind, LoadOpts, ModelRef } from '@bench/harness-ts';

/**
 * B12: RunAnywhere React Native SDK 0.20.27 (`@runanywhere/core` + backends `@runanywhere/llamacpp` for GGUF LLM / VLM
 * and `@runanywhere/onnx` for sherpa-onnx STT / TTS). Nitro modules over the prebuilt "runanywhere-commons" C++ core
 * (RACommons / librac_commons), which bundles its own llama.cpp, ONNX Runtime and sherpa-onnx.
 *
 * Status (docs/tools/runanywhere.md): the package does not compile in variant `main` (Android: Nitro 0.33-generated
 * Kotlin specs vs react-native-nitro-modules 0.37.2; iOS: Swift 6 concurrency errors + `AudioCaptureLevel` not visible
 * to Swift), so these adapters are type-checked but not registered in any variant yet (adapters/index.ts).
 */
export const RA_TOOL = 'runanywhere';
export const RA_VERSION = '0.20.27';

/**
 * Proto enum values from `@runanywhere/proto-ts/model_types` 0.20.27. `ModelCategory` and `InferenceFramework` are not
 * re-exported by `@runanywhere/core` (the docs import them from there), and proto-ts is installed only nested under
 * each @runanywhere package, so the app uses the numeric values.
 */
export const CATEGORY = { language: 1, speechRecognition: 2, speechSynthesis: 3, multimodal: 6, embedding: 8 } as const;
export const FRAMEWORK = { onnx: 1, llamaCpp: 2, sherpa: 23 } as const;

/** Greedy decoding, as the other LLM adapters. */
export const GREEDY: LlmOptions = { temperature: 0, topK: 1, topP: 1 };

/**
 * Thinking switch: `LlmOptions.reasoning.mode` ('off' maps to ReasoningMode OFF in the generation request). Default off
 * (policy: no-think for Qwen3), `loadOpts.thinking: true` turns it on.
 */
export function reasoning(opts: LoadOpts): LlmOptions['reasoning'] {
  return { mode: opts.thinking === true ? 'on' : 'off', includeInOutput: false };
}

/**
 * B12 finding: `reasoning: { mode: 'off' }` does not stop Qwen3 from thinking (the first run spent all 32 tokens in the
 * thought channel, empty answer). Fallback per the plan: Qwen3's `/no_think` soft switch in the user prompt, kept
 * together with `reasoning.mode = 'off'`. `loadOpts.thinking: true` disables both.
 */
export function noThink(prompt: string, opts: LoadOpts): string {
  return opts.thinking === true ? prompt : `${prompt} /no_think`;
}

let sdk: Promise<Record<string, unknown>> | null = null;

/**
 * Once per process: register both backends, then `RunAnywhere.initialize({})` (docs "Registering a backend": register
 * before initializing). No apiKey: the default environment is DEVELOPMENT, which the SDK calls "keyless local mode"
 * (no credentials required; a production environment requires an apiKey). The network phase (device registration,
 * telemetry, model assignments) still starts in the background and fails non-fatally without a key / connection.
 */
export function ensureSdk(): Promise<Record<string, unknown>> {
  if (!sdk) {
    sdk = (async () => {
      const t0 = performance.now();
      const llama = await LlamaCPP.register();
      // Lazy: a binary built without @runanywhere/onnx (BENCH_EXCLUDE) has no ONNX hybrid object.
      let onnx: boolean | string;
      try {
        const { ONNX } = require('@runanywhere/onnx') as typeof import('@runanywhere/onnx');
        onnx = await ONNX.register();
      } catch (e) {
        onnx = `ONNX.register() failed: ${e instanceof Error ? e.message : String(e)}`;
      }
      await RunAnywhere.initialize({});
      return { llamaRegistered: llama, onnxRegistered: onnx, initMs: Math.round(performance.now() - t0), isReady: RunAnywhere.isReady, version: RunAnywhere.version, environment: 'development (default, no apiKey)' };
    })().catch((e) => {
      sdk = null;
      throw e;
    });
  }
  return sdk;
}

export interface ModelSpec {
  id: string;
  name: string;
  category: number;
  framework: number;
  /** Manifest files: https url + file name (may contain a sub-directory, e.g. `espeak-ng-data/af_dict`). */
  files: { url: string; filename: string }[];
}

/**
 * Model registration through the public API only. B12 finding: `models.register` rejects local `file://` urls
 * ("model.download_url must be an http(s) URL" / "invalid or missing file URL"), and the RN SDK exports no import call
 * for a file already on disk (Swift's `importModel` is internal here), so the harness' pre-seeded files cannot be used.
 * The adapter registers the manifest's https urls and lets the SDK download them into its own model storage
 * (`models.download`, once; later runs find them DOWNLOADED), then `models.load(id)`. Download time is recorded in
 * `params.download`, outside the timed run.
 */
export async function loadRegisteredModel(spec: ModelSpec, model: ModelRef): Promise<Record<string, unknown>> {
  const init = await ensureSdk();
  let info = (await RunAnywhere.models.list()).find((m) => m.id === spec.id);
  if (!info) {
    info = await RunAnywhere.models.register({
      id: spec.id,
      name: spec.name,
      category: spec.category as never,
      framework: spec.framework as never,
      ...(spec.files.length === 1 && /\.tar\.bz2$|\.zip$/.test(spec.files[0].filename)
        ? { archiveUrl: spec.files[0].url, archiveLayout: 'nestedDirectory' as const }
        : spec.files.length === 1 ? { url: spec.files[0].url } : { files: spec.files.map((f) => ({ url: f.url, filename: f.filename, required: true })) }),
    });
  }
  const t0 = performance.now();
  let events = 0;
  let last: unknown = null;
  await drain(RunAnywhere.models.download(spec.id), (ev) => {
    events++;
    last = ev;
  });
  const downloadMs = Math.round(performance.now() - t0);
  const after = (await RunAnywhere.models.list()).find((m) => m.id === spec.id);
  const t1 = performance.now();
  const loaded = await RunAnywhere.models.load(spec.id);
  const sdkLoadMs = Math.round(performance.now() - t1);
  return {
    sdk: init,
    registryId: spec.id,
    manifestId: model.id,
    download: { ms: downloadMs, events, last, localPath: after?.localPath ?? null, registryStatus: after?.registryStatus ?? null, downloadSizeBytes: after?.downloadSizeBytes ?? null },
    sdkLoadMs,
    loaded: { category: loaded.category, actualBackend: loaded.actualBackend, actualDevice: loaded.actualDevice },
  };
}

export function modelFiles(model: ModelRef): { url: string; filename: string }[] {
  return model.manifest.files.map((f) => ({ url: f.url, filename: f.name }));
}

/**
 * Backend record (decision 6 in `bench/docs/PLAN.md`). Users cannot choose an accelerator: `LoadOptions.accelerator` / `useGpu` /
 * `threads` are rejected by `models.load` ("cannot be carried by the native load ABI yet"). The Android llama.cpp
 * backend is a CPU-only build (log line "CPU-only build: ignoring user gpu_layers"); iOS llama.cpp may use Metal.
 * `GenerationResult.actualBackend` / `actualDevice` are recorded when the SDK fills them.
 */
export function raBackend(framework: string, result?: Pick<GenerationResult, 'actualBackend' | 'actualDevice'>): BackendInfo {
  const kind: BackendKind = Platform.OS === 'android' ? 'cpu' : 'unknown';
  return {
    kind,
    requested: 'default (no accelerator option in the RN load ABI)',
    threads: null,
    evidence: result?.actualDevice ? 'library-reported' : 'config',
    detail: `${RA_TOOL} ${RA_VERSION} ${framework}; actualBackend=${result?.actualBackend ?? 'n/a'} actualDevice=${result?.actualDevice ?? 'n/a'}; ${Platform.OS === 'android' ? 'Android llama.cpp backend is a CPU-only build' : 'iOS: check the llama.cpp offload log line'}`,
  };
}

/** Strip `<think>...</think>` (Qwen3 may write an empty block with thinking off). */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*<think>[\s\S]*$/, '').trim();
}

/** README: "Hermes: consume SDK AsyncIterable streams with manual [Symbol.asyncIterator]() loops, not for await...of". */
export async function drain<T>(stream: AsyncIterable<T>, onItem: (item: T) => void): Promise<void> {
  const it = stream[Symbol.asyncIterator]();
  try {
    for (;;) {
      const step = await it.next();
      if (step.done) return;
      onItem(step.value);
    }
  } finally {
    await it.return?.();
  }
}
