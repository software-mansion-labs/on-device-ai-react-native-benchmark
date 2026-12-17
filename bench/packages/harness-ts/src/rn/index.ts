/**
 * React Native implementation of the harness environment.
 * File system, download and SHA-256 come from react-native-blob-util (already a peer dependency of
 * react-native-executorch, so it adds no extra native module to the `main` variant).
 */
import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import * as Device from 'expo-device';
import type { FileSystemPort, HarnessEnv, MemoryProbe, PhoneInfo } from '../types';
import { monotonicNow } from '../timer';
import { bytesToBase64 } from '../runner';

export const blobFs: FileSystemPort = {
  join: (...parts) => parts.join('/').replace(/\/+/g, '/'),
  exists: (p) => ReactNativeBlobUtil.fs.exists(p),
  stat: async (p) => {
    if (!(await ReactNativeBlobUtil.fs.exists(p))) return null;
    const st = await ReactNativeBlobUtil.fs.stat(p);
    return { bytes: Number(st.size) };
  },
  mkdirp: async (p) => {
    // mkdir is not recursive on every platform: create parents one by one.
    const parts = p.split('/').filter(Boolean);
    let cur = p.startsWith('/') ? '' : '.';
    for (const part of parts) {
      cur = `${cur}/${part}`;
      if (!(await ReactNativeBlobUtil.fs.exists(cur))) {
        try { await ReactNativeBlobUtil.fs.mkdir(cur); } catch (e) {
          if (!String(e).toLowerCase().includes('exist')) throw e;
        }
      }
    }
  },
  writeText: (p, t) => ReactNativeBlobUtil.fs.writeFile(p, t, 'utf8'),
  readText: (p) => ReactNativeBlobUtil.fs.readFile(p, 'utf8') as Promise<string>,
  unlink: (p) => ReactNativeBlobUtil.fs.unlink(p),
  // Binary side files (embedding vectors): base64 through the bridge, decoded natively by blob-util.
  writeBytes: async (p, data) => { await ReactNativeBlobUtil.fs.writeFile(p, bytesToBase64(data), 'base64'); },
  sha256: (p) => ReactNativeBlobUtil.fs.hash(p, 'sha256'),
  download: async (url, path, onProgress) => {
    const tmp = `${path}.part`;
    if (await ReactNativeBlobUtil.fs.exists(tmp)) await ReactNativeBlobUtil.fs.unlink(tmp);
    const res = await ReactNativeBlobUtil.config({ path: tmp, fileCache: false, timeout: 600_000 })
      .fetch('GET', url)
      .progress({ interval: 500 }, (received, total) => onProgress?.(Number(received), Number(total)));
    const status = res.info().status;
    if (status < 200 || status >= 300) {
      await ReactNativeBlobUtil.fs.unlink(tmp).catch(() => {});
      throw new Error(`download ${url}: HTTP ${status}`);
    }
    if (await ReactNativeBlobUtil.fs.exists(path)) await ReactNativeBlobUtil.fs.unlink(path);
    await ReactNativeBlobUtil.fs.mv(tmp, path);
  },
};

/**
 * Phone identity. `model` stays as before (expo-device modelName: "iPhone 17" on iOS, Build.MODEL "SM-S911B" on
 * Android, "Simulator iOS" on the simulator). C6 f adds optional fields: `marketingName` (iOS only: modelName on a
 * device, the simulator's device name on the simulator; Android has no marketing-name API, the report maps `model`
 * through devices.json `marketingName`), `modelId` (iOS machine id), `manufacturer`, `osBuild` (osBuildId: Android
 * Build.DISPLAY, iOS build number) and `osBuildFingerprint` (Android Build.FINGERPRINT).
 */
export function phoneInfo(): PhoneInfo {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const opt = (k: string, v: string | null | undefined) => (v ? { [k]: String(v) } : {});
  const marketingName = platform === 'ios' ? (Device.isDevice ? Device.modelName : Device.deviceName) : null;
  return {
    platform,
    model: Device.modelName ?? Device.modelId ?? 'unknown',
    os: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? String(Platform.Version),
    isSimulator: !Device.isDevice,
    ...opt('marketingName', marketingName),
    ...opt('modelId', Device.modelId),
    ...opt('manufacturer', Device.manufacturer),
    ...opt('osBuild', Device.osBuildId),
    ...opt('osBuildFingerprint', Device.osBuildFingerprint),
  };
}

/**
 * Bench root = where the host driver (tools/driver, C7) drops run plans and models and collects results.
 * iOS: <Documents>/bench (devicectl / simctl reach the app data container).
 * Android: the app-specific external files dir <sdcard>/Android/data/<pkg>/files/bench if it exists (the driver creates
 * it with `adb shell mkdir`; adb can read and write it on any build, including non-debuggable release APKs where
 * `run-as` is refused), otherwise the internal <filesDir>/bench (debug builds, seeded through `run-as`).
 * Resolved once by initBenchRoot() before the first read; until then the internal dir is used.
 */
const internalBenchRoot = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/bench`;
const externalBenchRoot =
  Platform.OS === 'android' && ReactNativeBlobUtil.fs.dirs.SDCardDir ? `${ReactNativeBlobUtil.fs.dirs.SDCardDir}/bench` : null;
let currentBenchRoot = internalBenchRoot;
let benchRootResolved = false;

/** Picks the external bench root on Android when the driver created it. Idempotent. */
export async function initBenchRoot(): Promise<string> {
  if (benchRootResolved) return currentBenchRoot;
  benchRootResolved = true;
  if (externalBenchRoot) {
    try {
      if (await ReactNativeBlobUtil.fs.isDir(externalBenchRoot)) currentBenchRoot = externalBenchRoot;
    } catch {
      // external storage unavailable: keep the internal root
    }
  }
  return currentBenchRoot;
}

export function getBenchRoot(): string {
  return currentBenchRoot;
}

export function createRnEnv(opts: { memory?: MemoryProbe; appVersion?: string; log?: (m: string) => void } = {}): HarnessEnv {
  return {
    phone: phoneInfo(),
    fs: blobFs,
    memory: opts.memory,
    now: monotonicNow,
    // Getters: the root may switch to the external dir after initBenchRoot().
    get modelsDir() { return `${currentBenchRoot}/models`; },
    get resultsDir() { return `${currentBenchRoot}/results`; },
    get benchRoot() { return currentBenchRoot; },
    appVersion: opts.appVersion,
    log: opts.log ?? ((m) => console.log(m)),
  };
}

/** Path the host driver drops a run plan at: <benchRoot>/runplan.json */
export function getRunPlanPath(): string {
  return `${currentBenchRoot}/runplan.json`;
}
