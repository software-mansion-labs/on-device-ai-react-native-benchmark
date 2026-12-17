import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {
  getActiveModel,
  getRegistryEntry,
  isAvailable,
  prepareBuiltInModel,
  registerModel,
  setModel,
  unloadModel,
  type GenerationConfig,
  type InferenceBackend,
} from 'expo-ai-kit';
import type { BackendInfo, BackendKind, LoadOpts, ModelRef } from '@bench/harness-ts';

export const AIKIT_TOOL = 'expo-ai-kit';
export const AIKIT_VERSION = '0.18.2';

/** LiteRT-LM runtimes the package bundles (android/build.gradle, scripts/install-litertlm.sh). */
export const AIKIT_LITERTLM = Platform.OS === 'ios' ? 'LiteRT-LM C 0.19.1 (CLiteRTLM.xcframework)' : 'litertlm-android 0.19.1';

/**
 * OS-provided engines (Apple Foundation Models / Speech / Vision / NaturalLanguage, ML Kit): the package neither chooses
 * nor reports a compute unit, so `system` + `config` with the engine name in `detail` (decision 6 in `bench/docs/PLAN.md`).
 */
export function systemBackend(engine: string): BackendInfo {
  return { kind: 'system', threads: null, evidence: 'config', detail: `${engine} (OS-managed; compute unit not exposed by ${AIKIT_TOOL} ${AIKIT_VERSION})` };
}

/** Built-in generation model id of the platform (the package's reserved ids). */
export const BUILT_IN_LLM = Platform.OS === 'ios' ? 'apple-fm' : 'mlkit';
export const BUILT_IN_LLM_ENGINE =
  Platform.OS === 'ios' ? 'FoundationModels SystemLanguageModel.default' : 'ML Kit GenAI Prompt API (Gemini Nano via AICore)';

/** Active generation engine after `activateLlm` (the package keeps ONE active model process-wide). */
export interface ActiveLlm {
  packageModelId: string;
  builtIn: boolean;
  backend: BackendInfo;
  generation: GenerationConfig;
  /**
   * LiteRT-LM only: the harness file and the package path it was moved to for `setModel` (moved back right after).
   * `copied`: the rename failed (Android release: external bench root -> internal package dir, two file systems), so
   * the file was copied instead and the copy is deleted right after `setModel`.
   */
  moved?: { from: string; to: string; copied: boolean };
}

/**
 * Where the package expects a downloadable model (`LlmModelFiles` in the native code): iOS
 * `Library/Application Support/ExpoAiKit/Models/<id>.litertlm`, Android `<filesDir>/models/<id>.litertlm`. The package
 * has no "load from path" API; `setModel` only checks that this file exists.
 */
function packageModelPath(packageModelId: string): string {
  const dirs = ReactNativeBlobUtil.fs.dirs;
  const root = Platform.OS === 'ios' ? `${dirs.LibraryDir}/Application Support/ExpoAiKit/Models` : `${dirs.DocumentDir}/models`;
  return `${root}/${packageModelId}.litertlm`;
}

function litertBackend(requested: InferenceBackend): BackendInfo {
  const kind: BackendKind = requested === 'cpu' ? 'cpu' : requested === 'gpu' ? 'gpu' : 'unknown';
  return {
    kind,
    requested,
    threads: null,
    evidence: requested === 'auto' ? 'unknown' : 'config',
    detail:
      `${AIKIT_LITERTLM}, Backend.${requested === 'cpu' ? 'CPU' : requested === 'gpu' ? 'GPU' : 'GPU with silent CPU fallback ("auto")'}; ` +
      'the package reports neither the engine backend nor thread count',
  };
}

/**
 * Activates the generation model for a manifest entry:
 * - `files: []` -> the platform built-in (Apple FM on iOS, ML Kit Prompt API / Gemini Nano on Android) via
 *   `isAvailable` + `prepareBuiltInModel` + `setModel('apple-fm' | 'mlkit')`;
 * - one `.litertlm` file -> a custom LiteRT-LM model: `registerModel` (id = manifest id, sha256/bytes from the manifest),
 *   the harness-downloaded file is MOVED (same filesystem, no copy) into the package's model directory, then
 *   `setModel(id, { backend })`, and moved back right after (the engine has it open by then). When the rename fails
 *   (Android release APKs keep the bench root in the EXTERNAL files dir, the package dir is internal: two file
 *   systems, `File.renameTo` returns false) the file is COPIED in and the copy is unlinked right after `setModel`; the
 *   copy is inside the timed load (docs/tools/expo-ai-kit.md).
 *
 * Sampling: greedy where the engine allows it. Apple FM: temperature 0 (+ maxTokens); LiteRT-LM: topK 1 (topP 1,
 * temperature 1, seed 0 because the package fills unspecified sampler fields with Gemma defaults); ML Kit: the package
 * applies no generation config ("uses its own defaults").
 */
export async function activateLlm(model: ModelRef, opts: LoadOpts, maxTokens: number): Promise<ActiveLlm> {
  const file = model.manifest.files[0];
  if (!file) {
    // Built-in. isAvailable(): iOS = Apple FM ready now; Android = ML Kit supported (may still need a download).
    if (!(await isAvailable())) {
      throw new Error(
        `${AIKIT_TOOL}: built-in model ${BUILT_IN_LLM} unavailable (isAvailable() = false): ` +
          (Platform.OS === 'ios'
            ? 'needs iOS 26+, Apple Intelligence enabled and the model downloaded'
            : 'ML Kit GenAI Prompt API reports this device as unsupported (no Gemini Nano / AICore)'),
      );
    }
    await prepareBuiltInModel();
    const generation: GenerationConfig = Platform.OS === 'ios' ? { temperature: 0, maxTokens } : {};
    await setModel(BUILT_IN_LLM, { generation });
    return { packageModelId: BUILT_IN_LLM, builtIn: true, backend: systemBackend(BUILT_IN_LLM_ENGINE), generation };
  }

  const requested = (opts.backend ?? 'cpu') as InferenceBackend;
  if (!['cpu', 'gpu', 'auto'].includes(requested)) throw new Error(`${AIKIT_TOOL}: backend must be cpu | gpu | auto, got ${requested}`);
  const id = model.id;
  if (!getRegistryEntry(id)) {
    registerModel({
      id,
      name: model.manifest.name,
      parameterCount: `${model.manifest.params ?? '?'}B`,
      quantization: model.manifest.quant ?? 'unknown',
      downloadUrl: file.url,
      sha256: file.sha256,
      sizeBytes: file.bytes,
      contextWindow: 4096,
      minRamBytes: 0,
      supportedPlatforms: ['ios', 'android'],
      license: model.manifest.licence ?? 'unknown',
      preferredBackend: requested,
    });
  }
  const from = model.primaryPath;
  const to = packageModelPath(id);
  const dir = to.slice(0, to.lastIndexOf('/'));
  if (!(await ReactNativeBlobUtil.fs.isDir(dir))) await ReactNativeBlobUtil.fs.mkdir(dir);
  if (await ReactNativeBlobUtil.fs.exists(to)) await ReactNativeBlobUtil.fs.unlink(to);
  let copied = false;
  try {
    await ReactNativeBlobUtil.fs.mv(from, to);
  } catch (e) {
    // renameTo failed and left the source in place (react-native-blob-util mv); a cross-file-system move is a copy.
    if (Platform.OS !== 'android' || !(await ReactNativeBlobUtil.fs.exists(from))) throw e;
    if (await ReactNativeBlobUtil.fs.exists(to)) await ReactNativeBlobUtil.fs.unlink(to);
    await ReactNativeBlobUtil.fs.cp(from, to);
    copied = true;
  }
  const moved = { from, to, copied };
  const generation: GenerationConfig = { topK: 1, topP: 1, temperature: 1, seed: 0 };
  try {
    await setModel(id, { backend: requested, generation });
  } finally {
    // Move the file back as soon as the engine is initialised (LiteRT-LM keeps the mapped inode, a rename does not
    // affect it), so a later crash cannot strand it in the package dir and make the harness re-download it. A copy is
    // unlinked instead: the open/mapped inode stays valid until the engine closes it (checked on the S23: generation
    // after the unlink passes).
    await moveBack(moved);
  }
  return { packageModelId: id, builtIn: false, backend: litertBackend(requested), generation, moved };
}

async function moveBack(moved: { from: string; to: string; copied: boolean }): Promise<void> {
  if (moved.copied) {
    if (await ReactNativeBlobUtil.fs.exists(moved.to)) await ReactNativeBlobUtil.fs.unlink(moved.to);
    return;
  }
  if (await ReactNativeBlobUtil.fs.exists(moved.to)) {
    if (await ReactNativeBlobUtil.fs.exists(moved.from)) await ReactNativeBlobUtil.fs.unlink(moved.from);
    await ReactNativeBlobUtil.fs.mv(moved.to, moved.from);
  }
}

export async function deactivateLlm(active: ActiveLlm | null): Promise<void> {
  if (!active) return;
  if (!active.builtIn) await unloadModel().catch(() => {});
}

export function activeModelId(): string {
  try {
    return getActiveModel();
  } catch {
    return 'unknown';
  }
}

/** Pick the platform's default manifest id (adapters have one `defaultModelId`, engines differ per OS). */
export function perPlatform(ios: string, android: string): string {
  return Platform.OS === 'ios' ? ios : android;
}
