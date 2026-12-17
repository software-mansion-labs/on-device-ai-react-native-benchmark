import type { RunOpts } from '@bench/harness-ts';
import { detectionLimits } from '../shared';
import {
  COCO80_LABELS, COCO91_LABELS, decodeDetr, decodeYoloEnd2End, IMAGENET_MEAN, IMAGENET_STD, imageToTensor,
  type Detection, type TensorPrepOptions, type TensorTransform,
} from '@bench/vision-pre-post';
import type { ImageBuffer } from '../../image/jpeg';
import { TfliteVisionAdapter, VISION_SMOKE_ID, r4, type TfliteOutputs, type VisionInput } from './vision';

/** Same output shape and sanity as the RNE (A10) and onnxruntime (B4) detectors. */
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

/** Output buffer whose tensor has this shape (onnx2tf drops the output names, so RF-DETR is matched by shape). */
function outputByShape(out: TfliteOutputs, match: (shape: number[]) => boolean, what: string): { data: Float32Array; shape: number[] } {
  const i = out.tensors.findIndex((t) => match(t.shape));
  if (i < 0) throw new Error(`no output tensor for ${what}; outputs ${out.tensors.map((t) => `${t.name} ${t.dataType} [${t.shape.join(',')}]`).join('; ')}`);
  const t = out.tensors[i];
  if (t.dataType !== 'float32') throw new Error(`output ${t.name} is ${t.dataType}, expected float32`);
  return { data: new Float32Array(out.buffers[i]), shape: t.shape };
}

abstract class TfliteDetectorAdapter extends TfliteVisionAdapter<DetectOutput> {
  protected abstract prep: TensorPrepOptions;
  protected abstract scoreThreshold: number;
  protected abstract decodeHead(out: TfliteOutputs, t: TensorTransform, score: number, nmsIou: number | null): Detection[];
  protected abstract describe: Record<string, unknown>;

  protected prepare(img: ImageBuffer) {
    const p = imageToTensor(img, { ...this.prep, layout: 'nhwc' });
    const { mode, width, height, padValue, mean, std } = this.prep;
    return {
      // The buffer is exactly 1*H*W*3 float32; the package copies it with TfLiteTensorCopyFromBuffer before the run.
      inputs: [p.data.buffer as ArrayBuffer],
      ctx: p.transform,
      params: { inputSize: [width, height], resizeMode: mode, padValue: mode === 'letterbox' ? padValue ?? 114 : null, normalisation: mean ? 'imagenet mean/std after /255' : '/255', mean: mean ?? null, std: std ?? null, tensor: `float32 ${p.dims.join('x')} NHWC RGB` },
    };
  }

  protected decode(out: TfliteOutputs, ctx: unknown, _img: ImageBuffer, runOpts: RunOpts) {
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

/** YOLO26n 640, LiteRT export (C4): input [1,640,640,3] NHWC, output Identity [1,300,6] with boxes normalised 0..1. */
export class TfliteYoloAdapter extends TfliteDetectorAdapter {
  id = 'react-native-fast-tflite/vision-yolo';
  defaultModelId = 'yolo26n-640-litert-fp32';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
  protected scoreThreshold = 0.25;
  protected prep: TensorPrepOptions = { width: 640, height: 640, mode: 'letterbox', padValue: 114 };
  protected describe = { head: 'YOLO26 end2end Identity [1,300,6] = x1,y1,x2,y2 (normalised 0..1 of the 640 letterbox),score,class', labels: 'COCO80', postprocess: '@bench/vision-pre-post decodeYoloEnd2End normalizedBoxes (JS)' };

  protected decodeHead(out: TfliteOutputs, t: TensorTransform, score: number, nmsIou: number | null): Detection[] {
    const o = outputByShape(out, (s) => s.length === 3 && s[2] === 6, 'YOLO end2end [1,N,6]');
    return decodeYoloEnd2End(o.data, o.shape[1], COCO80_LABELS, t, { scoreThreshold: score, nmsIouThreshold: nmsIou, normalizedBoxes: true });
  }
}

/** RF-DETR Nano 384, LiteRT export (C4): input [1,384,384,3] NHWC; outputs Identity [1,300,4] boxes, Identity_1 [1,300,91] logits. */
export class TfliteRfDetrAdapter extends TfliteDetectorAdapter {
  id = 'react-native-fast-tflite/vision-rfdetr-nano';
  defaultModelId = 'rfdetr-nano-litert-fp32';
  smokeInput = { id: VISION_SMOKE_ID, input: {} as VisionInput, sanity: personSanity };
  protected scoreThreshold = 0.5;
  protected prep: TensorPrepOptions = { width: 384, height: 384, mode: 'stretch', mean: IMAGENET_MEAN, std: IMAGENET_STD };
  protected describe = { head: 'RF-DETR logits [1,300,91] sigmoid, top-300 over queries x classes; boxes [1,300,4] cxcywh normalised (outputs matched by shape)', labels: 'COCO91 (category ids)', postprocess: '@bench/vision-pre-post decodeDetr sigmoid (JS)' };

  protected decodeHead(out: TfliteOutputs, t: TensorTransform, score: number, nmsIou: number | null): Detection[] {
    const boxes = outputByShape(out, (s) => s.length === 3 && s[2] === 4, 'boxes [1,Q,4]');
    const logits = outputByShape(out, (s) => s.length === 3 && s[2] > 4, 'logits [1,Q,C]');
    const [, q, c] = logits.shape;
    return decodeDetr(logits.data, boxes.data, q, c, COCO91_LABELS, t, { activation: 'sigmoid', scoreThreshold: score, nmsIouThreshold: nmsIou, topK: 300 });
  }
}
