/**
 * Cheap summaries of bulky outputs (images, depth maps, audio), written into the result instead of the data.
 * Added 2026-12-03 for the Vulkan time-limit checks: a GPU job cut by the driver returns without an error and
 * leaves garbage in the output, which shows up as a changed checksum between identical calls, as a flat or
 * saturated image, or as loud noise in audio.
 */

/** FNV-1a over the bytes (every `stride`-th byte), as 8 hex digits. */
export function fnv1a(data: ArrayLike<number>, stride = 1): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i += stride) {
    h ^= data[i] & 0xff;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface ByteStats {
  bytes: number;
  mean: number;
  std: number;
  /** Share of bytes equal to 0 and to 255. */
  zeros: number;
  saturated: number;
  checksum: string;
}

export function byteStats(data: Uint8Array): ByteStats {
  let s = 0, s2 = 0, z = 0, sat = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    s += v; s2 += v * v;
    if (v === 0) z++; else if (v === 255) sat++;
  }
  const n = data.length || 1;
  const mean = s / n;
  return { bytes: data.length, mean: r3(mean), std: r3(Math.sqrt(Math.max(0, s2 / n - mean * mean))), zeros: r3(z / n), saturated: r3(sat / n), checksum: fnv1a(data) };
}

export interface FloatStats {
  count: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  std: number | null;
  /** NaN or infinite values. */
  nonFinite: number;
  checksum: string;
}

export function floatStats(data: Float32Array): FloatStats {
  let s = 0, s2 = 0, lo = Infinity, hi = -Infinity, bad = 0, n = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (!Number.isFinite(v)) { bad++; continue; }
    n++; s += v; s2 += v * v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const mean = n ? s / n : null;
  return {
    count: data.length, min: n ? r3(lo) : null, max: n ? r3(hi) : null, mean: mean == null ? null : r3(mean),
    std: mean == null ? null : r3(Math.sqrt(Math.max(0, s2 / n - mean * mean))), nonFinite: bad,
    checksum: fnv1a(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), 4),
  };
}

export interface AudioStats {
  /** RMS of the samples (full scale = 1). Speech here is around 0.06 to 0.12; the noise of a cut GPU job was 0.33 to 0.36. */
  rms: number;
  peak: number;
  /** Share of samples at or beyond full scale. */
  clipped: number;
  /** Zero crossings per sample; speech about 0.11, noise about 0.37 at 24 kHz. */
  zeroCrossingRate: number;
  nonFinite: number;
}

export function audioStats(samples: Float32Array): AudioStats {
  let s2 = 0, peak = 0, clip = 0, zc = 0, bad = 0, prev = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (!Number.isFinite(v)) { bad++; continue; }
    const a = Math.abs(v);
    s2 += v * v;
    if (a > peak) peak = a;
    if (a >= 0.999) clip++;
    if (i > 0 && (v < 0) !== (prev < 0)) zc++;
    prev = v;
  }
  const n = samples.length || 1;
  return { rms: r3(Math.sqrt(s2 / n)), peak: r3(peak), clipped: r3(clip / n), zeroCrossingRate: r3(zc / n), nonFinite: bad };
}

const r3 = (v: number) => Math.round(v * 1e3) / 1e3;
