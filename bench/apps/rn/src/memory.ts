import type { MemoryProbe } from '@bench/harness-ts';
import { getMemoryInfo } from '../modules/bench-memory';

/** A3: iOS phys_footprint / Android PSS through the local Expo module `modules/bench-memory`. */
export function createMemoryProbe(): MemoryProbe | undefined {
  try {
    const first = getMemoryInfo();
    return {
      metric: first.metric,
      sample: async () => getMemoryInfo().footprintBytes / (1024 * 1024),
    };
  } catch (e) {
    console.warn(`[memory] native module unavailable: ${String(e)}`);
    return undefined;
  }
}
