import type { RunOpts } from '@bench/harness-ts';
import { detectionLimits } from '../shared';
import {
  COCO80_LABELS, COCO91_LABELS, decodeDetr, decodeYoloEnd2End, IMAGENET_MEAN, IMAGENET_STD, imageToTensor,
  type Detection, type TensorPrepOptions, type TensorTransform,
} from '@bench/vision-pre-post';
import { Tensor, type InferenceSession } from 'onnxruntime-react-native';
import type { ImageBuffer } from '../../image/jpeg';
import { OrtVisionAdapter, VISION_SMOKE_ID, r4, type VisionInput } from './vision';

/** Same output shape and sanity as the RNE detectors (adapters/rne/detect.ts). */
export interface DetectOutput {
  detections: Detection[];
  count: number;
  persons: number;
}

function personSanity(out: unknown) {
  const o = out as DetectOutput;
  const top = (o?.detections ?? []).slice(0, 4).map((d) => `${d.label} ${d.score.toFixed(2)}`).join(', ');
  return { pass: (o?.persons ?? 0) >= 1, note: `${o?.persons ?? 0} person / ${o?.count ?? 0} boxes: ${top}` };
}

function threshold(runOpts: RunOpts, key: string, dflt: number | null): number | null {
  const v = runOpts[key];
  return typeof v === 'number' ? v : v === null ? null : dflt;
}

abstract class OrtDetectorAdapter extends OrtVisionAdapter<DetectOutput> {
  protected abstract prep: TensorPrepOptions;
  protected abstract inputName: string;
  protected abstract scoreThreshold: number;
  protected abstract decodeHead(out: InferenceSession.ReturnType, t: TensorTransform, score: number, nmsIou: number | null): Detection[];
  protected abstract describe: Record<string, unknown>;

  protected prepare(img: ImageBuffer) {
    const p = imageToTensor(img, this.prep);
    const { mode, width, height, padValue, mean, std } = this.prep;
    return {
      feeds: { [this.inputName]: new Tensor('float32', p.data, p.dims) },
      ctx: p.transform,
      params: { inputSize: [width, height], resizeMode: mode, padValue: mode === 'letterbox' ? padValue ?? 114 : null, normalisation: mean ? 'imagenet mean/std after /255' : '/255', mean: mean ?? null, std: std ?? null, tensor: `float32 ${p.dims.join('x')} NCHW RGB` },
    };
  }

  protected decode(out: InferenceSession.ReturnType, ctx: unknown, _img: ImageBuffer, runOpts: RunOpts) {
    // C5 d: measure mode keeps every box with score >= 0.001, top 100 per image (fair COCO mAP); smoke keeps the
    // model's usual threshold. runOpts.scoreThreshold / maxDetections override both.
    const lim = detectionLimits(runOpts, { scoreThreshold: this.scoreThreshold, maxDetections: 300 });
    const score = lim.scoreThreshold;
    const nmsIou = threshold(runOpts, 'nmsIouThreshold', null);
    const detections = this.decodeHead(out, ctx as TensorTransform, score, nmsIou)
      .sort((a, b) => b.score - a.score)
      .slice(0, lim.maxDetections)
      .map((d) => ({ label: d.label, score: r4(d.score), box: d.box.map(r4) as Detection['box'] }));
    return {
      output: { detections, count: detections.length, persons: detections.filter((d) => d.label === 'person').length },
      params: { ...this.describe, confidenceThreshold: score, maxDetections: lim.maxDetections, detectionPolicy: lim.detectionPolicy, iouThreshold: nmsIou, nms: nmsIou == null ? 'none (NMS-free head)' : `per-class greedy NMS, iou ${nmsIou}` },
    };
  }
}

/** YOLO26n 640, fp32 ONNX from the Ultralytics release (end-to-end head: output0 [1,300,6]). */
export class OrtYoloAdapter extends OrtDetectorAdapter {
  id = 'onnxruntime-react-native/vision-yolo';
  defaultModelId = 'yolo26n-640-onnx-fp32';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
  protected inputName = 'images';
  protected scoreThreshold = 0.25;
  protected prep: TensorPrepOptions = { width: 640, height: 640, mode: 'letterbox', padValue: 114 };
  protected describe = { head: 'YOLO26 end2end output0 [1,300,6] = x1,y1,x2,y2,score,class (letterbox px)', labels: 'COCO80', postprocess: '@bench/vision-pre-post decodeYoloEnd2End (JS)' };

  protected decodeHead(out: InferenceSession.ReturnType, t: TensorTransform, score: number, nmsIou: number | null): Detection[] {
    const o = out.output0;
    const rows = Number(o.dims[1]);
    return decodeYoloEnd2End(o.data as Float32Array, rows, COCO80_LABELS, t, { scoreThreshold: score, nmsIouThreshold: nmsIou });
  }
}

/** RF-DETR Nano 384, fp32 ONNX from onnx-community (HF): logits [1,300,91] + pred_boxes [1,300,4] cxcywh. */
export class OrtRfDetrAdapter extends OrtDetectorAdapter {
  id = 'onnxruntime-react-native/vision-rfdetr-nano';
  defaultModelId = 'rfdetr-nano-onnx-fp32';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
  protected inputName = 'pixel_values';
  protected scoreThreshold = 0.5;
  protected freeDims = { batch_size: 1, height: 384, width: 384 };
  protected prep: TensorPrepOptions = { width: 384, height: 384, mode: 'stretch', mean: IMAGENET_MEAN, std: IMAGENET_STD };
  protected describe = { head: 'RF-DETR logits [1,300,91] sigmoid, top-300 over queries x classes; pred_boxes cxcywh normalised', labels: 'COCO91 (category ids)', postprocess: '@bench/vision-pre-post decodeDetr sigmoid (JS)', freeDimensionOverrides: { batch_size: 1, height: 384, width: 384 } };

  protected decodeHead(out: InferenceSession.ReturnType, t: TensorTransform, score: number, nmsIou: number | null): Detection[] {
    const logits = out.logits;
    const [, q, c] = logits.dims.map(Number);
    return decodeDetr(logits.data as Float32Array, out.pred_boxes.data as Float32Array, q, c, COCO91_LABELS, t, { activation: 'sigmoid', scoreThreshold: score, nmsIouThreshold: nmsIou, topK: 300 });
  }
}
