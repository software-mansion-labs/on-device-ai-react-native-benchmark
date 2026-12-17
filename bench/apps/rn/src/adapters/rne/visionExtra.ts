import {
  createDepthEstimator, createInpainter, createInstanceSegmenter, createStyleTransfer, models,
  type DepthEstimator, type DepthEstimatorModel, type Inpainter, type InpainterModel, type InstanceSegmenter,
  type InstanceSegmenterModel, type StyleTransfer, type StyleTransferModel,
} from 'react-native-executorch';
import type { ModelRef } from '@bench/harness-ts';
import type { ImageBuffer } from '../../image/jpeg';
import { rneRegistryVariant } from './common';
import { byteStats, floatStats, type ByteStats, type FloatStats } from './outputStats';
import { RneVisionAdapter, VISION_SMOKE_ID, r4, type VisionInput } from './vision';

/**
 * Heavier image tasks of react-native-executorch 0.11.1, added 2026-12-03 for the Vulkan time-limit checks (run
 * `2026-12-03-vulkan-timeout`): instance segmentation, style transfer, depth estimation, inpainting. They are not
 * measured systems of the benchmark, so there is no accuracy scoring: the output is reduced to counts and to the
 * statistics and checksum of outputStats.ts, which is enough to see a broken or changing result.
 * Preprocessing options come from RNE's registry entry of the same export; only the path is local.
 */

const anyOutput = (out: unknown) => ({ pass: out != null, note: JSON.stringify(out).slice(0, 160) });

export interface InstanceSegOutput {
  count: number;
  /** Up to five instances by confidence. */
  top: Array<{ label: string; score: number; maskFraction: number }>;
  /** Checksum over all masks, in result order. */
  masksChecksum: string;
}

type AnySegModel = InstanceSegmenterModel<'xyxy', string>;

abstract class RneInstanceSegAdapter extends RneVisionAdapter<InstanceSegOutput> {
  protected abstract registryGroup: Record<string, unknown>;
  protected abstract registryGroupName: string;
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: anyOutput };
  private registryName = '';
  private segmenter: InstanceSegmenter<'xyxy', string> | null = null;

  protected async create(model: ModelRef): Promise<void> {
    const v = rneRegistryVariant<AnySegModel>(this.registryGroup, this.registryGroupName, model);
    this.registryName = v.name;
    this.segmenter = await createInstanceSegmenter({ modelPath: this.requirePath(model, 'model'), modelOpts: v.entry.modelOpts });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.segmenter) throw new Error(`${this.id}: not loaded`);
    const raw = await this.segmenter.segmentInstances(img);
    let h = '';
    const items = raw.map((r) => {
      const st = byteStats(r.mask.data);
      h += st.checksum;
      return { label: String(r.label), score: r4(r.confidence), maskFraction: r4(1 - st.zeros) };
    });
    items.sort((a, b) => b.score - a.score);
    return {
      output: { count: items.length, top: items.slice(0, 5), masksChecksum: byteStats(new Uint8Array(Array.from(h, (c) => c.charCodeAt(0)))).checksum },
      params: { rneRegistry: this.registryName, thresholds: 'RNE registry defaults' },
    };
  }

  protected dispose(): void {
    this.segmenter?.dispose();
    this.segmenter = null;
  }
}

export class RneYoloSegXLargeAdapter extends RneInstanceSegAdapter {
  id = 'react-native-executorch/vision-yolo-seg-x';
  defaultModelId = 'yolo26x-seg-640-rne-vulkan-fp16';
  protected registryGroup = models.instanceSegmentation.YOLO26.XLARGE.SIZE_640 as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.instanceSegmentation.YOLO26.XLARGE.SIZE_640';
}

export class RneFastSamXAdapter extends RneInstanceSegAdapter {
  id = 'react-native-executorch/vision-fastsam-x';
  defaultModelId = 'fastsam-x-rne-vulkan-fp16';
  protected registryGroup = models.instanceSegmentation.FASTSAM.X as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.instanceSegmentation.FASTSAM.X';
}

export interface ImageSummaryOutput {
  width: number;
  height: number;
  format: string;
  stats: ByteStats;
}

const imageSummary = (img: ImageBuffer): ImageSummaryOutput => ({ width: img.width, height: img.height, format: img.format, stats: byteStats(img.data) });

export class RneStyleTransferAdapter extends RneVisionAdapter<ImageSummaryOutput> {
  id = 'react-native-executorch/vision-style-candy';
  defaultModelId = 'style-transfer-candy-rne-vulkan-fp16';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: anyOutput };
  private registryName = '';
  private runner: StyleTransfer | null = null;

  protected async create(model: ModelRef): Promise<void> {
    const v = rneRegistryVariant<StyleTransferModel>(models.styleTransfer.CANDY as unknown as Record<string, unknown>, 'models.styleTransfer.CANDY', model);
    this.registryName = v.name;
    this.runner = await createStyleTransfer({ modelPath: this.requirePath(model, 'model'), modelOpts: v.entry.modelOpts });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.runner) throw new Error(`${this.id}: not loaded`);
    return { output: imageSummary(await this.runner.transferStyle(img)), params: { rneRegistry: this.registryName } };
  }

  protected dispose(): void {
    this.runner?.dispose();
    this.runner = null;
  }
}

export interface DepthOutput {
  width: number;
  height: number;
  stats: FloatStats;
}

export class RneDepthAdapter extends RneVisionAdapter<DepthOutput> {
  id = 'react-native-executorch/vision-depth-anything';
  defaultModelId = 'depth-anything-v2-small-rne-vulkan-fp16';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: anyOutput };
  private registryName = '';
  private runner: DepthEstimator | null = null;

  protected async create(model: ModelRef): Promise<void> {
    const v = rneRegistryVariant<DepthEstimatorModel>(models.depthEstimation.DEPTH_ANYTHING_V2_SMALL as unknown as Record<string, unknown>, 'models.depthEstimation.DEPTH_ANYTHING_V2_SMALL', model);
    this.registryName = v.name;
    this.runner = await createDepthEstimator({ modelPath: this.requirePath(model, 'model'), modelOpts: v.entry.modelOpts });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.runner) throw new Error(`${this.id}: not loaded`);
    const d = await this.runner.estimateDepth(img);
    return { output: { width: d.width, height: d.height, stats: floatStats(d.data) }, params: { rneRegistry: this.registryName } };
  }

  protected dispose(): void {
    this.runner?.dispose();
    this.runner = null;
  }
}

/** MI-GAN 512. The hole is the central rectangle covering a quarter of the frame (half of each side). */
export class RneInpaintAdapter extends RneVisionAdapter<ImageSummaryOutput> {
  id = 'react-native-executorch/vision-migan';
  defaultModelId = 'migan-512-rne-vulkan-fp16';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: anyOutput };
  private registryName = '';
  private runner: Inpainter | null = null;

  protected async create(model: ModelRef): Promise<void> {
    const v = rneRegistryVariant<InpainterModel>(models.inpainting.MIGAN.SIZE_512 as unknown as Record<string, unknown>, 'models.inpainting.MIGAN.SIZE_512', model);
    this.registryName = v.name;
    this.runner = await createInpainter({ modelPath: this.requirePath(model, 'model'), modelOpts: v.entry.modelOpts });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.runner) throw new Error(`${this.id}: not loaded`);
    const { width: w, height: h } = img;
    const mask = new Uint8Array(w * h);
    for (let y = Math.floor(h / 4); y < Math.floor((3 * h) / 4); y++) mask.fill(255, y * w + Math.floor(w / 4), y * w + Math.floor((3 * w) / 4));
    const out = await this.runner.inpaint(img, { data: mask, width: w, height: h, format: 'gray', layout: 'hwc' });
    return { output: imageSummary(out), params: { rneRegistry: this.registryName, mask: 'central rectangle, half of each side (built inside the timer)' } };
  }

  protected dispose(): void {
    this.runner?.dispose();
    this.runner = null;
  }
}
