import { createSemanticSegmenter, models, type SemanticSegmenter, type SemanticSegmenterModel } from 'react-native-executorch';
import type { ModelRef } from '@bench/harness-ts';
import type { SegmentationSummary } from '@bench/vision-pre-post';
import type { ImageBuffer } from '../../image/jpeg';
import { RneVisionAdapter, VISION_SMOKE_ID, r4, type VisionInput } from './vision';

type SelfieLabel = 'background' | 'person';
const SELFIE = models.semanticSegmentation.SELFIE_SEGMENTATION.XNNPACK_FP32 as SemanticSegmenterModel<SelfieLabel>;
/** Background transparent, person opaque red: lets us count person pixels in the RGBA buffer RNE returns. */
const COLORMAP: Record<SelfieLabel, [number, number, number, number]> = { background: [0, 0, 0, 0], person: [255, 0, 0, 255] };

/**
 * MediaPipe selfie segmentation through `createSemanticSegmenter`. RNE returns an RGBA image at input resolution
 * (class colours, or a grey probability mask for single-channel models), not class indices, so the adapter
 * reduces it to per-class pixel fractions (SegmentationSummary). The mask itself is not stored.
 * RNE 0.11.0 quirk: for this 1-channel export the mask is double-sigmoided (see infer()); the adapter compensates.
 */
export class RneSelfieSegAdapter extends RneVisionAdapter<SegmentationSummary> {
  id = 'react-native-executorch/vision-selfie-seg';
  defaultModelId = 'selfie-segmentation-rne-xnnpack-fp32';
  smokeInput = {
    id: VISION_SMOKE_ID,
    input: {} as VisionInput,
    sanity: (out: unknown) => {
      const o = out as SegmentationSummary;
      const person = o?.pixelFraction?.[o.labels.indexOf('person')] ?? 0;
      return { pass: person >= 0.02 && person <= 0.95, note: `person ${(person * 100).toFixed(1)}% of pixels` };
    },
  };
  private segmenter: SemanticSegmenter<SelfieLabel> | null = null;

  protected async create(model: ModelRef): Promise<void> {
    this.segmenter = await createSemanticSegmenter<SelfieLabel>({ modelPath: this.requirePath(model, 'model'), modelOpts: SELFIE.modelOpts });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.segmenter) throw new Error(`${this.id}: not loaded`);
    const res = await this.segmenter.segment(img, COLORMAP);
    const { data, width, height } = res.buffer;
    const n = width * height;
    // Colour path (K>1 models): person pixels are opaque. Grey-mask path (1-channel models, incl. this selfie export):
    // RNE writes sigmoid(output)*255, but the export already ends in a sigmoid, so the mask is sigmoid(p) in
    // [0.5, 0.73] (observed grey 116..199 incl. lanczos overshoot, bimodal at ~128 and ~186). p >= 0.5 therefore
    // maps to grey >= sigmoid(0.5)*255 = 158.7; the plain >= 128 count (RNE's mask taken at face value) is kept too.
    const threshold = res.colormap ? 128 : 159;
    const mode = res.colormap ? 'colormap-alpha>=128' : 'grey-mask>=159 (undo double sigmoid: p>=0.5)';
    let person = 0;
    let person128 = 0;
    let lo = 255, hi = 0;
    const hist = new Array<number>(16).fill(0);
    for (let i = 0; i < n; i++) {
      const v = res.colormap ? data[i * 4 + 3] : data[i * 4];
      if (v >= threshold) person++;
      if (v >= 128) person128++;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      hist[v >> 4]++;
    }
    const labels = [...SELFIE.modelOpts.labels];
    const fracPerson = person / n;
    return {
      output: { labels, width, height, pixelFraction: labels.map((l) => r4(l === 'person' ? fracPerson : 1 - fracPerson)) },
      params: {
        rneRegistry: 'models.semanticSegmentation.SELFIE_SEGMENTATION.XNNPACK_FP32',
        resizeMode: SELFIE.modelOpts.resizeMode,
        outInterpolation: SELFIE.modelOpts.outInterpolation,
        maskReduction: mode,
        personFractionRneMaskAt128: r4(person128 / n),
        maskStats: { min: lo, max: hi, hist16: hist.map((h) => r4(h / n)) },
        postprocess: 'RNE: argmax/sigmoid + colormap + resize to input size (native ops); pixel counting in JS (inside the timer)',
      },
    };
  }

  protected dispose(): void {
    this.segmenter?.dispose();
    this.segmenter = null;
  }
}
