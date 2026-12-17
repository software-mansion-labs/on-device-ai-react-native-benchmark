import { createObjectDetector, models, type ObjectDetector, type ObjectDetectorModel } from 'react-native-executorch';
import type { ModelRef, RunOpts } from '@bench/harness-ts';
import { detectionLimits } from '../shared';
import { normalizeBox, type Detection } from '@bench/vision-pre-post';
import type { ImageBuffer } from '../../image/jpeg';
import { rneRegistryVariant } from './common';
import { RneVisionAdapter, VISION_SMOKE_ID, r4, type VisionInput } from './vision';

export interface DetectOutput {
  detections: Detection[];
  count: number;
  persons: number;
}

type AnyDetectorModel = ObjectDetectorModel<'xyxy', string>;

function personSanity(out: unknown) {
  const o = out as DetectOutput;
  const top = (o?.detections ?? []).slice(0, 4).map((d) => `${d.label} ${d.score.toFixed(2)}`).join(', ');
  return { pass: (o?.persons ?? 0) >= 1, note: `${o?.persons ?? 0} person / ${o?.count ?? 0} boxes: ${top}` };
}

/**
 * Object detection through `createObjectDetector`. The label list, resize mode, normalisation and default
 * thresholds are taken from RNE's registry entry for the same export; only the path is local.
 */
abstract class RneDetectorAdapter extends RneVisionAdapter<DetectOutput> {
  /** The registry group of the model (all backend variants) and its dotted path; the variant follows the manifest entry. */
  protected abstract registryGroup: Record<string, unknown>;
  protected abstract registryGroupName: string;
  private registryEntry: AnyDetectorModel | null = null;
  private registryName = '';
  private detector: ObjectDetector<'xyxy', string> | null = null;

  protected async create(model: ModelRef): Promise<void> {
    const v = rneRegistryVariant<AnyDetectorModel>(this.registryGroup, this.registryGroupName, model);
    this.registryEntry = v.entry;
    this.registryName = v.name;
    this.detector = await createObjectDetector({ modelPath: this.requirePath(model, 'model'), modelOpts: v.entry.modelOpts });
  }

  protected async infer(img: ImageBuffer, opts?: RunOpts) {
    if (!this.detector || !this.registryEntry) throw new Error(`${this.id}: not loaded`);
    const o = this.registryEntry.modelOpts;
    // C5 d: measure mode passes confidence 0.001 and keeps the top 100 boxes (fair COCO mAP); smoke keeps RNE's
    // registry defaults (unlimited boxes after NMS).
    const lim = detectionLimits(opts, { scoreThreshold: o.defaultConfidenceThreshold, maxDetections: 300 });
    const raw = await this.detector.detectObjects(img, { confidenceThreshold: lim.scoreThreshold, iouThreshold: o.defaultIouThreshold });
    const detections: Detection[] = raw
      .map((d) => {
        const b = d.box as { xmin: number; ymin: number; xmax: number; ymax: number };
        return { label: String(d.label), score: r4(d.confidence), box: normalizeBox(b.xmin, b.ymin, b.xmax, b.ymax, img.width, img.height).map(r4) as Detection['box'] };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, lim.maxDetections);
    return {
      output: { detections, count: detections.length, persons: detections.filter((d) => d.label === 'person').length },
      params: {
        rneRegistry: this.registryName,
        resizeMode: o.resizeMode,
        confidenceThreshold: lim.scoreThreshold,
        maxDetections: lim.maxDetections,
        detectionPolicy: lim.detectionPolicy,
        iouThreshold: o.defaultIouThreshold,
        postprocess: 'RNE: box decode/scale in worklet, NMS native (cv.nms, standard)',
      },
    };
  }

  protected dispose(): void {
    this.detector?.dispose();
    this.detector = null;
  }
}

/** YOLO26n 640. Default manifest entry: XNNPACK int8 (fp32 is deprecated in 0.11.0); Core ML / Vulkan fp16 entries use the same adapter. */
export class RneYoloAdapter extends RneDetectorAdapter {
  id = 'react-native-executorch/vision-yolo';
  defaultModelId = 'yolo26n-640-rne-xnnpack-int8';
  protected registryGroup = models.objectDetection.YOLO26.NANO.SIZE_640 as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.objectDetection.YOLO26.NANO.SIZE_640';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
}

/**
 * YOLO26 m / l / x at 640 (2026-12-03): the heavier sizes of the same export family, added for the Vulkan time-limit
 * checks (one forward pass of the larger sizes may run for seconds on a phone GPU). Not part of the measured systems.
 */
export class RneYoloMediumAdapter extends RneDetectorAdapter {
  id = 'react-native-executorch/vision-yolo-m';
  defaultModelId = 'yolo26m-640-rne-vulkan-fp16';
  protected registryGroup = models.objectDetection.YOLO26.MEDIUM.SIZE_640 as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.objectDetection.YOLO26.MEDIUM.SIZE_640';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
}
export class RneYoloLargeAdapter extends RneDetectorAdapter {
  id = 'react-native-executorch/vision-yolo-l';
  defaultModelId = 'yolo26l-640-rne-vulkan-fp16';
  protected registryGroup = models.objectDetection.YOLO26.LARGE.SIZE_640 as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.objectDetection.YOLO26.LARGE.SIZE_640';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
}
export class RneYoloXLargeAdapter extends RneDetectorAdapter {
  id = 'react-native-executorch/vision-yolo-x';
  defaultModelId = 'yolo26x-640-rne-vulkan-fp16';
  protected registryGroup = models.objectDetection.YOLO26.XLARGE.SIZE_640 as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.objectDetection.YOLO26.XLARGE.SIZE_640';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
}

/** RF-DETR Nano. Default manifest entry: XNNPACK int8 (fp32 is deprecated in 0.11.0); Core ML / Vulkan fp16 entries use the same adapter. */
export class RneRfDetrAdapter extends RneDetectorAdapter {
  id = 'react-native-executorch/vision-rfdetr-nano';
  defaultModelId = 'rfdetr-nano-rne-xnnpack-int8';
  protected registryGroup = models.objectDetection.RFDETR_NANO as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.objectDetection.RFDETR_NANO';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
}
