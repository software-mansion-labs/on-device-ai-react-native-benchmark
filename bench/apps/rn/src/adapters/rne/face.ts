import { createKeypointDetector, models, type KeypointDetector, type KeypointDetectorModel } from 'react-native-executorch';
import type { ModelRef } from '@bench/harness-ts';
import { normalizeBox, type Box, type FaceDetection, type Landmark } from '@bench/vision-pre-post';
import type { ImageBuffer } from '../../image/jpeg';
import { rneRegistryVariant } from './common';
import { RneVisionAdapter, VISION_SMOKE_ID, r4, type VisionInput } from './vision';

export interface FaceOutput {
  faces: FaceDetection[];
  count: number;
}

type AnyKeypointModel = KeypointDetectorModel<'xyxy', string | number>;

/**
 * Smoke ROIs on the 1024x685 smoke image (normalised). The faces of the three players are ~60-70 px wide, about
 * 6% of the frame: too small for BlazeFace short-range (a selfie-distance detector), and Face Mesh takes the crop
 * of ONE face by design (RNE docs: "feed it the crop of a detector such as BLAZEFACE"). So the harness crops,
 * outside the timer: BlazeFace gets a 300x300 px upper-body crop of the centre player (#9), Face Mesh a
 * 120x120 px crop around his face.
 */
export const BLAZEFACE_SMOKE_ROI: Box = [0.368, 0.295, 0.661, 0.733];
export const FACEMESH_SMOKE_ROI: Box = [0.456, 0.431, 0.573, 0.606];

abstract class RneKeypointAdapter extends RneVisionAdapter<FaceOutput> {
  /** The registry group of the model (all backend variants) and its dotted path; the variant follows the manifest entry. */
  protected abstract registryGroup: Record<string, unknown>;
  protected abstract registryGroupName: string;
  private registryEntry: AnyKeypointModel | null = null;
  private registryName = '';
  private detector: KeypointDetector<'xyxy', string | number> | null = null;

  protected async create(model: ModelRef): Promise<void> {
    const v = rneRegistryVariant<AnyKeypointModel>(this.registryGroup, this.registryGroupName, model);
    this.registryEntry = v.entry;
    this.registryName = v.name;
    this.detector = await createKeypointDetector({ modelPath: this.requirePath(model, 'model'), modelOpts: v.entry.modelOpts });
  }

  protected async infer(img: ImageBuffer) {
    if (!this.detector || !this.registryEntry) throw new Error(`${this.id}: not loaded`);
    const raw = await this.detector.detectKeypoints(img);
    const faces: FaceDetection[] = raw.map((d) => {
      const b = d.box as { xmin: number; ymin: number; xmax: number; ymax: number };
      const landmarks: Landmark[] = Object.entries(d.landmarks).map(([name, p]) => {
        const lm = p as { x: number; y: number; confidence: number; depth?: number };
        const out: Landmark = { name, x: r4(lm.x / img.width), y: r4(lm.y / img.height), score: r4(lm.confidence) };
        if (lm.depth !== undefined) out.z = r4(lm.depth / img.width);
        return out;
      });
      return { score: r4(d.confidence), box: normalizeBox(b.xmin, b.ymin, b.xmax, b.ymax, img.width, img.height).map(r4) as Box, landmarks };
    });
    const o = this.registryEntry.modelOpts;
    return {
      output: { faces, count: faces.length },
      params: {
        rneRegistry: this.registryName,
        resizeMode: o.resizeMode,
        confidenceThreshold: o.defaultConfidenceThreshold,
        iouThreshold: o.defaultIouThreshold,
        coords: 'normalised to the ROI crop',
        postprocess: 'RNE: weighted NMS native (cv.nms), keypoint scaling in worklet',
      },
    };
  }

  protected dispose(): void {
    this.detector?.dispose();
    this.detector = null;
  }
}

/** MediaPipe BlazeFace (short-range), XNNPACK fp32: face boxes + 6 landmarks. */
export class RneBlazeFaceAdapter extends RneKeypointAdapter {
  id = 'react-native-executorch/vision-blazeface';
  defaultModelId = 'blazeface-rne-xnnpack-fp32';
  protected registryGroup = models.keypointDetection.BLAZEFACE as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.keypointDetection.BLAZEFACE';
  smokeInput = {
    id: `${VISION_SMOKE_ID}-roi-face9`,
    input: { roi: BLAZEFACE_SMOKE_ROI } as VisionInput,
    sanity: (out: unknown) => {
      const o = out as FaceOutput;
      const f = o?.faces?.[0];
      return { pass: (o?.count ?? 0) >= 1, note: `${o?.count ?? 0} face(s)${f ? `, top ${f.score} with ${f.landmarks.length} landmarks` : ''}` };
    },
  };
}

/** MediaPipe Face Mesh, XNNPACK fp32: 468 3-D landmarks + face presence score for one face crop. */
export class RneFaceMeshAdapter extends RneKeypointAdapter {
  id = 'react-native-executorch/vision-facemesh';
  defaultModelId = 'facemesh-rne-xnnpack-fp32';
  protected registryGroup = models.keypointDetection.FACEMESH as unknown as Record<string, unknown>;
  protected registryGroupName = 'models.keypointDetection.FACEMESH';
  smokeInput = {
    id: `${VISION_SMOKE_ID}-roi-face9-tight`,
    input: { roi: FACEMESH_SMOKE_ROI } as VisionInput,
    sanity: (out: unknown) => {
      const o = out as FaceOutput;
      const f = o?.faces?.[0];
      const n = f?.landmarks.length ?? 0;
      return { pass: (o?.count ?? 0) >= 1 && n >= 468, note: `${o?.count ?? 0} face(s), ${n} landmarks${f ? `, score ${f.score}` : ''}` };
    },
  };
}
