/**
 * Core types of the benchmark harness. Mirrors bench/packages/schema/*.schema.json.
 * Flutter and KMP implement the same shapes in Dart / Kotlin.
 */

export const SCHEMA_VERSION = '1.0.0' as const;
export const HARNESS_VERSION = '0.1.0' as const;

export type Family =
  | 'llm' | 'vlm' | 'stt' | 'stt-live' | 'tts' | 'embed' | 'vision' | 'structured' | 'tools';

export type Variant = 'main' | 'onnx' | 'callstack' | 'native' | 'flutter' | 'kmp';

export type BackendKind =
  | 'cpu' | 'xnnpack' | 'gpu' | 'metal' | 'vulkan' | 'opencl' | 'coreml' | 'ane' | 'mlx'
  | 'npu' | 'nnapi' | 'qnn' | 'system' | 'unknown';

export interface BackendInfo {
  kind: BackendKind;
  requested?: string;
  threads?: number | null;
  detail?: string;
  evidence?: 'library-reported' | 'config' | 'inferred' | 'unknown';
}

export type Mode = 'smoke' | 'measure';

/** One file of a model as listed in data/models/manifest.json. */
export interface ManifestFile {
  name: string;
  role?: string;
  url: string;
  sha256: string; // hex or "unverified"
  bytes: number;
}

export interface ManifestModel {
  name: string;
  tool: string;
  family: Family;
  quant?: string | null;
  backend?: string;
  params?: number | null;
  licence?: string;
  licenceQuestion?: string | null;
  source?: string;
  notes?: string;
  files: ManifestFile[];
}

export interface ModelManifest {
  schemaVersion: typeof SCHEMA_VERSION;
  updatedAt?: string;
  models: Record<string, ManifestModel>;
}

/** What an adapter receives in load(): the manifest entry plus local paths of the downloaded files. */
export interface ModelRef {
  id: string;
  manifest: ManifestModel;
  /** Local absolute paths, same order as manifest.files. */
  localPaths: string[];
  /** Convenience: path of the first file. */
  primaryPath: string;
  /** Look up a downloaded file by role or name. */
  path(roleOrName: string): string | undefined;
}

export interface LoadOpts {
  /** Requested backend; adapter-specific string ("xnnpack", "coreml", "gpu", ...). */
  backend?: string;
  [key: string]: unknown;
}

export interface RunOpts {
  /** Called for streaming outputs (LLM tokens, STT partials). The harness stamps TTFT on the first call. */
  onPartial?: (chunk: unknown) => void;
  signal?: AbortSignal;
  /**
   * Set by the runner: plan mode. Adapters use it for measurement-only settings (full embedding vectors, detection
   * score threshold 0.001 / 100 boxes, structured maxNewTokens 512); smoke keeps the light defaults.
   */
  mode?: Mode;
  /** Set by the runner: run id of the result this run() produces (file name stem of side files). */
  runId?: string;
  /**
   * Set by the runner when the file system can write binary data: writes `data` to
   * `<resultsDir>/<planId>/<subdir>/<fileName>` and returns the absolute device path. The host driver pulls
   * `results/<planId>/` recursively, so side files land next to the JSONs (e.g. `vectors/<runId>.f32`).
   */
  writeArtifact?: (subdir: string, fileName: string, data: Uint8Array) => Promise<string>;
  [key: string]: unknown;
}

/**
 * How Qwen3-style thinking was disabled for an LLM-family run (input.params.thinking, B7 f policy):
 * `off:api` = the package's own switch (chat-template `enable_thinking: false`, `thinking: { enabled: false }`, ...);
 * `off:prompt` = Qwen3's `/no_think` soft switch appended to the user turn (the package has no switch or it does not
 * work); `n/a` = the model does not think (system models, Gemma, ...) or the adapter does not touch it; `on` = thinking
 * deliberately enabled (`loadOpts.thinking: true` probes, never in measurement plans).
 */
export type ThinkingPolicy = 'off:api' | 'off:prompt' | 'n/a' | 'on';

/**
 * Where timing.ttftMs comes from (input.params.ttftBasis): `stream` = harness clock at the first onPartial;
 * `library` = the package's own first-token time; `none` = the package path used cannot stream (ttftMs null);
 * `stream-buffered` = streamed, but the package withholds deltas (ttft is close to e2e, not a real first token).
 */
export type TtftBasis = 'stream' | 'library' | 'none' | 'stream-buffered';

/** Metadata the adapter returns next to its output. Timing fields are optional and library-reported. */
export interface RunMeta {
  backend: BackendInfo;
  engineMs?: number | null;
  ttftMs?: number | null;
  prefillMs?: number | null;
  decodeMs?: number | null;
  firstAudioMs?: number | null;
  /**
   * B13: load time measured inside the engine / native code (e.g. the MediaPipe bridge). When set, it replaces the
   * harness' JS wall time around load() in timing.loadWarmMs (the adapter keeps the JS number in params).
   */
  loadMs?: number | null;
  /** B13: clock of the library-reported numbers (loadMs / engineMs); copied to timing.clock. */
  clock?: 'performance.now' | 'monotonic-native';
  tokens?: { in?: number | null; out?: number | null; source?: 'library' | 'tokenizer' | 'estimate' };
  /** Options actually used (after defaults), stored under input.params. */
  params?: Record<string, unknown>;
}

export interface RunOutput<O> {
  output: O;
  meta: RunMeta;
}

export interface SmokeInput<I> {
  id: string;
  input: I;
  /** Returns true when the output is plausible ("transcript contains X", "JSON parses"). */
  sanity: (output: unknown) => boolean | { pass: boolean; note?: string };
}

export interface BenchAdapter<I = unknown, O = unknown> {
  /** "llama.rn/llm" */
  id: string;
  tool: string;
  toolVersion: string;
  family: Family;
  variant: Variant;
  /** Manifest model ids this adapter can load (used to build the default smoke plan). */
  defaultModelId: string;
  /** Platforms the adapter supports; omitted = both. */
  platforms?: Array<'ios' | 'android'>;
  smokeInput: SmokeInput<I>;
  /** True when the library downloads and stores the model files itself; the harness then downloads nothing for it. */
  managesOwnModelFiles?: boolean;
  load(model: ModelRef, opts: LoadOpts): Promise<void>;
  run(input: I, opts: RunOpts): Promise<RunOutput<O>>;
  unload(): Promise<void>;
  /**
   * Optional, called by the runner before every run() and NOT timed. For state that must be fresh
   * per measurement (a chat session whose KV cache / history would otherwise grow across repeats).
   * Receives the decoded input of the coming run (D0): per-input setup such as tool definitions
   * (`payload.tools`) can be applied here, outside the timed window.
   */
  beforeRun?(input?: I): Promise<void>;
  /** Turns a run-plan input (uri / text / payload) into the adapter's input type. */
  decodeInput(input: PlanInput): Promise<I> | I;
}

export interface PlanInput {
  id: string;
  dataset?: string;
  uri?: string;
  text?: string;
  payload?: unknown;
}

export interface PlanStep {
  adapterId: string;
  modelId: string;
  backend?: string;
  loadOpts?: Record<string, unknown>;
  runOpts?: Record<string, unknown>;
  inputs: PlanInput[];
}

export interface PlanSettings {
  warmups?: number;
  repeats?: number;
  interleave?: boolean;
  measureMemory?: boolean;
  /**
   * No-op, kept for plan compatibility: the harness cannot evict the OS page cache, so it cannot time a "truly cold"
   * load. timing.loadColdMs is always the first load of (adapter, model, backend) in the app process (measure mode).
   */
  coldLoad?: boolean;
  stopOnError?: boolean;
  cooldownMs?: number;
  /**
   * Periodic memory sample interval (ms) while a load or run is in flight, for `memory.peakMb`. Default: 250 when the
   * probe reports iOS phys_footprint, 0 (boundary samples only) for Android PSS (its smaps walk runs on the JS thread).
   */
  memorySampleMs?: number;
  /** Wait (ms) after `adapter.unload()` (and `gc()`) before sampling `memory.disposedMb`. Default 500. */
  disposeSettleMs?: number;
}

export interface RunPlan {
  schemaVersion: typeof SCHEMA_VERSION;
  planId: string;
  mode: Mode;
  description?: string;
  createdAt?: string;
  settings?: PlanSettings;
  steps: PlanStep[];
}

export interface PhoneInfo {
  platform: 'ios' | 'android';
  /** expo-device modelName: marketing name on iOS ("iPhone 17"), Build.MODEL on Android ("SM-S911B"). Unchanged. */
  model: string;
  os: string;
  osVersion: string;
  isSimulator: boolean;
  deviceId?: string;
  /**
   * C6 f: consistent human name. iOS = expo-device modelName; Android has no marketing-name API, so it is omitted and
   * the report maps `model` through the driver's devices.json `marketingName` (e.g. SM-S911B -> Galaxy S23).
   */
  marketingName?: string;
  /** expo-device modelId (iOS machine id, e.g. iPhone18,3; null on Android). */
  modelId?: string;
  /** expo-device manufacturer (Apple, samsung, Google). */
  manufacturer?: string;
  /** expo-device osBuildId: Android Build.DISPLAY, iOS build number (e.g. 23F79). */
  osBuild?: string;
  /** Android Build.FINGERPRINT (expo-device osBuildFingerprint). */
  osBuildFingerprint?: string;
}

/** See runner.ts "Memory policy". */
export interface MemorySnapshot {
  /** Sample right before this step's load (per load, not per plan). */
  baselineMb?: number | null;
  /** Sample right after load() resolved. */
  loadedMb?: number | null;
  /** Max of the load samples (incl. loadedMb) and of this result's run samples (incl. the post-run one). */
  peakMb?: number | null;
  /** Sample after unload() of this step's model + gc + settle. */
  disposedMb?: number | null;
  /** Number of samples peakMb was taken over. */
  peakSamples?: number;
  /** Extra wait (ms) after the settle until disposedMb was sampled (residual > 512 MB polling, max 3000). */
  disposeWaitMs?: number;
  metric?: 'phys_footprint' | 'pss' | 'unknown';
}

export interface BenchError {
  message: string;
  name?: string;
  stack?: string;
  phase?: 'download' | 'load' | 'run' | 'sanity' | 'unload' | 'memory';
}

export interface BenchResult {
  schemaVersion: typeof SCHEMA_VERSION;
  runId: string;
  planId: string;
  adapterId: string;
  tool: string;
  toolVersion: string;
  variant: Variant;
  family: Family;
  model: {
    id: string;
    name: string;
    file: string;
    sha256: string;
    bytes: number;
    quant?: string | null;
    files?: Array<{ name: string; sha256: string; bytes: number }>;
  };
  phone: PhoneInfo;
  backend: BackendInfo;
  mode: Mode;
  repeat?: { index: number; warmup: boolean; block?: number };
  input: { id: string; dataset?: string; bytes?: number; durationMs?: number; params?: Record<string, unknown> };
  timing: {
    /** Measure mode: first load of (adapter, model, backend) in this app process (see runner.ts load policy). */
    loadColdMs?: number | null;
    /** Measure mode: latest reload of the same triple in this process (null until one happened). Smoke: the load. */
    loadWarmMs?: number | null;
    e2eMs: number;
    engineMs?: number | null;
    ttftMs?: number | null;
    prefillMs?: number | null;
    decodeMs?: number | null;
    firstAudioMs?: number | null;
    clock?: 'performance.now' | 'monotonic-native';
  };
  tokens?: { in?: number | null; out?: number | null; source?: 'library' | 'tokenizer' | 'estimate' };
  memory?: MemorySnapshot;
  output?: unknown;
  sanity: 'pass' | 'fail' | 'skipped';
  sanityNote?: string;
  error?: BenchError;
  harnessVersion?: string;
  appVersion?: string;
  ts: string;
}

/* ---------- Environment the app injects into the harness ---------- */

export interface MemoryProbe {
  /** Current process footprint in MB (iOS phys_footprint, Android PSS). */
  sample(): Promise<number>;
  metric: 'phys_footprint' | 'pss' | 'unknown';
}

export interface FileSystemPort {
  exists(path: string): Promise<boolean>;
  stat(path: string): Promise<{ bytes: number } | null>;
  mkdirp(path: string): Promise<void>;
  writeText(path: string, text: string): Promise<void>;
  readText(path: string): Promise<string>;
  unlink(path: string): Promise<void>;
  /** Optional: write binary data (side files such as embedding vectors). Without it, RunOpts.writeArtifact is unset. */
  writeBytes?(path: string, data: Uint8Array): Promise<void>;
  sha256(path: string): Promise<string>;
  /** Download url to path, calling onProgress with bytes written. Must be resumable-agnostic (overwrite). */
  download(url: string, path: string, onProgress?: (written: number, total: number) => void): Promise<void>;
  join(...parts: string[]): string;
}

export interface HarnessEnv {
  phone: PhoneInfo;
  fs: FileSystemPort;
  memory?: MemoryProbe;
  /** Monotonic clock in ms. */
  now: () => number;
  /** Where downloaded models live. */
  modelsDir: string;
  /** Where results are written: <resultsDir>/<planId>/<runId>.json */
  resultsDir: string;
  /**
   * Bench root on the device (<Documents>/bench on iOS, <externalFilesDir>/bench or <filesDir>/bench on Android).
   * Relative plan input paths (`uri`, `payload.image`, e.g. `data/coco/val2017/x.jpg`) are resolved against it
   * (D0, `resolveInputPaths`). Omitted = the parent of `modelsDir`.
   */
  benchRoot?: string;
  log?: (msg: string) => void;
  appVersion?: string;
}
