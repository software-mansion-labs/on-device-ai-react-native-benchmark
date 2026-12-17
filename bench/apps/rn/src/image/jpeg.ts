import ReactNativeBlobUtil from 'react-native-blob-util';
import { decode as decodeJpeg } from 'jpeg-js';
import type { cv } from 'react-native-executorch';
import { base64ToBytes } from '../audio/wav';

export type ImageBuffer = cv.ImageBuffer;

/**
 * Reads a JPEG file into the raw RGB HWC buffer RNE's vision APIs take (`cv.ImageBuffer`).
 * RNE 0.11.0 has no image decoder of its own (its CV tasks and the multimodal chat session take
 * pixels, not files), so decoding is done in JS with jpeg-js. This is a harness cost, not a library
 * cost: adapters do it in `decodeInput` (untimed) or record it separately.
 */
export async function readJpegFile(path: string): Promise<ImageBuffer> {
  const b64 = (await ReactNativeBlobUtil.fs.readFile(path.replace(/^file:\/\//, ''), 'base64')) as string;
  const img = decodeJpeg(base64ToBytes(b64), { useTArray: true, formatAsRGBA: false });
  return { data: img.data, width: img.width, height: img.height, format: 'rgb', layout: 'hwc' };
}
