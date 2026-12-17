import { Platform } from 'react-native';
import type { TensorflowModelDelegate, TfliteModel } from 'react-native-fast-tflite';
import type { BackendInfo, BackendKind, LoadOpts } from '@bench/harness-ts';

export const TFLITE_TOOL = 'react-native-fast-tflite';
export const TFLITE_VERSION = '3.0.1';

/** Native TFLite runtime the package links (podspec `TensorFlowLiteC 2.17.0`, Android `com.google.ai.edge.litert:litert:1.4.0`). */
export const TFLITE_RUNTIME = Platform.OS === 'ios' ? 'TensorFlowLiteC 2.17.0 (CocoaPods)' : 'LiteRT 1.4.0 (com.google.ai.edge.litert, libtensorflowlite_jni.so)';

/**
 * Compute mode from the run-plan step `backend` -> the package's delegate list (`loadTensorflowModel(source, delegates)`):
 * - `cpu` (default): `[]`, the TFLite builtin CPU kernels. No XNNPACK: the C API interpreter the package creates applies no
 *   default delegate (both runtimes contain XNNPACK, but never log "Created TensorFlow Lite XNNPACK delegate for CPU."), and
 *   the package has no option for XNNPACK or for the thread count (docs/tools/react-native-fast-tflite.md).
 * - `coreml` (iOS): `['core-ml']`, needs `$EnableCoreMLDelegate=true` in the Podfile at build time (Expo plugin
 *   `enableCoreMLDelegate`).
 * - `gpu`: `['android-gpu']` on Android (TFLite GPU delegate V2, default options); `['metal']` on iOS, which the package
 *   rejects at load ("Metal Delegate is not yet supported!").
 * - `nnapi` (Android): `['nnapi']`, NNAPI delegate with default options.
 * Delegates that cannot take a node leave it on the CPU kernels; the package does not say how many nodes each took.
 */
export type TfliteMode = 'cpu' | 'coreml' | 'gpu' | 'nnapi';

export function resolveMode(opts: LoadOpts): TfliteMode {
  const req = String(opts.backend ?? '').toLowerCase();
  if (req === 'cpu' || req === 'coreml' || req === 'gpu' || req === 'nnapi') return req;
  if (req === 'core-ml') return 'coreml';
  if (req === 'android-gpu' || req === 'metal') return 'gpu';
  return 'cpu';
}

export function delegatesFor(mode: TfliteMode): TensorflowModelDelegate[] {
  switch (mode) {
    case 'coreml':
      return ['core-ml'];
    case 'gpu':
      return [Platform.OS === 'ios' ? 'metal' : 'android-gpu'];
    case 'nnapi':
      return ['nnapi'];
    default:
      return [];
  }
}

const KIND: Record<TfliteMode, BackendKind> = { cpu: 'cpu', coreml: 'coreml', gpu: 'gpu', nnapi: 'nnapi' };

/**
 * The package exposes only `model.delegates`, which echoes the requested list (cpp/HybridTfliteModel.cpp stores the
 * argument), so the evidence is `config`: the interpreter was created with that delegate without an error. How many
 * nodes the delegate actually took is printed only by the native runtime log (logcat / os_log), never returned to JS.
 */
export function tfliteBackend(mode: TfliteMode, model: TfliteModel | null): BackendInfo {
  const reported = model ? `[${model.delegates.join(', ')}]` : 'n/a';
  return {
    kind: KIND[mode],
    requested: mode,
    threads: null,
    evidence: 'config',
    detail:
      `${TFLITE_TOOL} ${TFLITE_VERSION}, ${TFLITE_RUNTIME}; loadTensorflowModel delegates [${delegatesFor(mode).join(', ')}], ` +
      `model.delegates ${reported} (echo of the request, not a partition report); ` +
      (mode === 'cpu'
        ? 'no delegate: TFLite builtin CPU kernels (no XNNPACK: the native log never shows the XNNPACK delegate being created), thread count = TFLite default, not settable through the package'
        : 'delegate accepted at interpreter creation; unsupported nodes stay on the CPU kernels (node split only in the native log)'),
  };
}
