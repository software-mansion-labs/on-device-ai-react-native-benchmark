import ReactNativeBlobUtil from 'react-native-blob-util';

/** Minimal base64 decoder (Hermes has atob, but keeping this dependency-free and predictable). */
export function base64ToBytes(b64: string): Uint8Array {
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < table.length; i++) lookup[table.charCodeAt(i)] = i;
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  // `clean` has no '=' padding any more, so floor(len * 3 / 4) is already the exact byte count
  // (subtracting the padding again dropped the last 1-2 bytes: harmless for WAV, fatal for JPEG's EOI).
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)], b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)], d = lookup[clean.charCodeAt(i + 3)];
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (n >> 16) & 0xff;
    if (o < out.length) out[o++] = (n >> 8) & 0xff;
    if (o < out.length) out[o++] = n & 0xff;
  }
  return out;
}

export interface WavData {
  sampleRate: number;
  channels: number;
  /** Mono float32 in [-1, 1]; multi-channel input is averaged. */
  samples: Float32Array;
  durationMs: number;
}

/** Parses a RIFF/WAVE file with PCM16 or IEEE float32 samples. */
export function parseWav(bytes: Uint8Array): WavData {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let pos = 12;
  let format = 1, channels = 1, sampleRate = 16000, bits = 16;
  let dataOff = -1, dataLen = 0;
  while (pos + 8 <= bytes.length) {
    const id = tag(pos);
    const len = dv.getUint32(pos + 4, true);
    if (id === 'fmt ') {
      format = dv.getUint16(pos + 8, true);
      channels = dv.getUint16(pos + 10, true);
      sampleRate = dv.getUint32(pos + 12, true);
      bits = dv.getUint16(pos + 22, true);
      if (format === 0xfffe) format = dv.getUint16(pos + 8 + 24, true); // WAVE_FORMAT_EXTENSIBLE sub-format
    } else if (id === 'data') {
      dataOff = pos + 8;
      dataLen = Math.min(len, bytes.length - dataOff);
      break;
    }
    pos += 8 + len + (len & 1);
  }
  if (dataOff < 0) throw new Error('WAV: no data chunk');
  const frameCount = Math.floor(dataLen / ((bits / 8) * channels));
  const samples = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    let acc = 0;
    for (let c = 0; c < channels; c++) {
      const off = dataOff + (i * channels + c) * (bits / 8);
      if (format === 3 && bits === 32) acc += dv.getFloat32(off, true);
      else if (bits === 16) acc += dv.getInt16(off, true) / 32768;
      else if (bits === 32) acc += dv.getInt32(off, true) / 2147483648;
      else if (bits === 8) acc += (bytes[off] - 128) / 128;
      else throw new Error(`WAV: unsupported format ${format}/${bits}-bit`);
    }
    samples[i] = acc / channels;
  }
  return { sampleRate, channels, samples, durationMs: (frameCount / sampleRate) * 1000 };
}

export async function readWavFile(path: string): Promise<WavData> {
  const b64 = (await ReactNativeBlobUtil.fs.readFile(path.replace(/^file:\/\//, ''), 'base64')) as string;
  return parseWav(base64ToBytes(b64));
}

/** Writes mono float32 samples as a PCM16 WAV file (used by TTS adapters). */
export async function writeWavFile(path: string, samples: Float32Array, sampleRate: number): Promise<void> {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    dv.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  const bytes = new Uint8Array(buf);
  // base64 encode
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += table[(triple >> 18) & 63] + table[(triple >> 12) & 63] +
      (i + 1 < bytes.length ? table[(triple >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? table[triple & 63] : '=');
  }
  await ReactNativeBlobUtil.fs.writeFile(path, out, 'base64');
}
