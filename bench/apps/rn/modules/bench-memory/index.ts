import { requireNativeModule } from 'expo-modules-core';

export interface MemoryInfo {
  /** iOS: task_vm_info.phys_footprint; Android: Debug.MemoryInfo.totalPss (both in bytes). */
  footprintBytes: number;
  /** iOS: resident_size; Android: totalPrivateDirty (bytes). Secondary number, for cross-checks. */
  secondaryBytes: number;
  /** Name of the primary metric. */
  metric: 'phys_footprint' | 'pss';
  /** Android: whether the process is marked low-memory; iOS: always false. */
  lowMemory: boolean;
}

export interface ThermalInfo {
  /** iOS ProcessInfo.thermalState: nominal | fair | serious | critical. Android PowerManager.currentThermalStatus:
   * none | light | moderate | severe | critical | emergency | shutdown. */
  state: string;
  /** Raw enum value (iOS 0-3, Android 0-6). */
  level: number;
  /** Android only: PowerManager.getThermalHeadroom(0) (API 30+), NaN when unsupported. */
  headroom?: number;
}

interface NativeBenchMemory {
  getMemoryInfo(): MemoryInfo;
  getThermalState?(): ThermalInfo;
}

const native = requireNativeModule<NativeBenchMemory>('BenchMemory');

export function getMemoryInfo(): MemoryInfo {
  return native.getMemoryInfo();
}

/** C7: OS thermal state. Throws on binaries built before the function existed. */
export function getThermalState(): ThermalInfo {
  if (typeof native.getThermalState !== 'function') throw new Error('BenchMemory.getThermalState not in this binary');
  return native.getThermalState();
}
