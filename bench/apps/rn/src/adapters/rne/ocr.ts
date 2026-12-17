import { createPaddleOcr, models, type PaddleOcr } from 'react-native-executorch';
import type { ModelRef } from '@bench/harness-ts';
import { hullBox, type OcrLine, type OcrResult } from '@bench/vision-pre-post';
import type { ImageBuffer } from '../../image/jpeg';
import { rneRegistryVariant } from './common';
import { RneVisionAdapter, VISION_SMOKE_ID, r4, type VisionInput } from './vision';

type PpOcrModel = typeof models.ocr.PADDLE.PPOCRV6_SMALL.XNNPACK;
const PPOCR_GROUP = models.ocr.PADDLE.PPOCRV6_SMALL as unknown as Record<string, unknown>;
/** Words visible in the smoke image: jersey numbers 15 / 9 / 28 and the "Reebok" / "Easton" brand marks. */
const SMOKE_TEXT = /reebok|easton|\b(15|9|28)\b/i;

/**
 * PP-OCRv6 small (DBNet detector + SVTR recogniser in one .pte) through `createPaddleOcr`. Detection, crop/rotate
 * of text quads, recognition and greedy CTC decoding all happen inside RNE; the charset is a separate JSON file.
 */
export class RneOcrAdapter extends RneVisionAdapter<OcrResult> {
  id = 'react-native-executorch/vision-ocr';
  defaultModelId = 'pp-ocrv6-small-rne-xnnpack-int8';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as OcrResult;
      const text = o?.text ?? '';
      return { pass: SMOKE_TEXT.test(text), note: `${o?.lines?.length ?? 0} lines: ${text.replace(/\n/g, ' | ').slice(0, 80)}` };
    },
  };
  private ocr: PaddleOcr | null = null;
  private registry: { entry: PpOcrModel; name: string } | null = null;

  protected async create(model: ModelRef): Promise<void> {
    this.registry = rneRegistryVariant<PpOcrModel>(PPOCR_GROUP, 'models.ocr.PADDLE.PPOCRV6_SMALL', model);
    this.ocr = await createPaddleOcr({
      modelPath: this.requirePath(model, 'model'),
      charsetPath: this.requirePath(model, 'charset'),
      modelOpts: this.registry.entry.modelOpts,
    });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.ocr || !this.registry) throw new Error(`${this.id}: not loaded`);
    const raw = await this.ocr.recognizeCharacters(img);
    const lines: OcrLine[] = raw.map((d) => ({ text: d.text, score: r4(d.confidence), box: hullBox(d.quad, img.width, img.height).map(r4) as OcrLine['box'] }));
    return {
      output: { lines, text: lines.map((l) => l.text).join('\n') },
      params: {
        rneRegistry: this.registry.name,
        confidenceThreshold: this.registry.entry.modelOpts.defaultConfidenceThreshold,
        precision: this.registry.name.endsWith('.XNNPACK') ? 'int8 DBNet detector + fp32 SVTR recogniser (per RNE registry comment)' : 'see manifest quant',
        postprocess: 'RNE: DB box extraction, quad crop, CTC decode, reading order',
      },
    };
  }

  protected dispose(): void {
    this.ocr?.dispose();
    this.ocr = null;
  }
}
