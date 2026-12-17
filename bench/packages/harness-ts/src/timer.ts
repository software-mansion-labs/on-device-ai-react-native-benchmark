/**
 * Monotonic clock. In React Native (Hermes) and Node, performance.now() is monotonic
 * and sub-millisecond; Date.now() is not monotonic and must not be used for timing.
 */
export function monotonicNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  // Node fallback without the global
  return Number(process.hrtime.bigint() / 1000n) / 1000;
}

export async function timed<T>(now: () => number, fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const t0 = now();
  const value = await fn();
  return { value, ms: now() - t0 };
}
