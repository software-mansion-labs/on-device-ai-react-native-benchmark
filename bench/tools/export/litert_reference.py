"""Host reference for the C4 LiteRT (.tflite) vision exports (ai-edge-litert Interpreter, Python).

Runs a YOLO26n and/or RF-DETR Nano .tflite on the smoke image with the same preprocessing as onnx_reference.py
(YOLO letterbox 640 pad 114 /255; RF-DETR stretch 384 /255 + ImageNet mean/std), but NHWC instead of NCHW, and
prints the detections. With --onnx-yolo / --onnx-rfdetr it also runs the ONNX file through onnx_reference.py
(onnxruntime CPU) and prints the parity (score and box deltas of IoU-matched detections).

Usage (venv: bench/tools/export/.venv-litert, see requirements-litert.txt):
  .venv-litert/bin/python -I litert_reference.py <image.jpg> [--yolo f.tflite] [--rfdetr f.tflite]
      [--onnx-yolo yolo26n.onnx] [--onnx-rfdetr model.onnx] [--rfdetr-config config.json]
      [--delegate xnnpack|none] [--threads N]

Output conventions handled here (see README.md "Tensor layouts"):
  YOLO26n tflite: input `images` [1,640,640,3] float32; output [1,300,6] = x1,y1,x2,y2 (normalised to the 640
  letterbox, 0..1, not pixels), score, class index (COCO80); end-to-end head, no NMS.
  RF-DETR tflite: input [1,384,384,3] float32; outputs logits [1,300,91] and boxes [1,300,4] cxcywh normalised
  (output order and names depend on the converter, matched by shape).
Quantized (int8) input/output tensors are (de)quantized with the tensor's scale / zero point.
"""
import argparse
import json
import os
import sys
import time
import zipfile

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # own onnx_reference.py (scripts dir, not data)
from onnx_reference import letterbox  # noqa: E402

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]


def interpreter(path, delegate, threads):
    from ai_edge_litert.interpreter import Interpreter, OpResolverType

    kw = {"num_threads": threads}
    if delegate == "none":
        kw["experimental_op_resolver_type"] = OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES
    it = Interpreter(model_path=path, **kw)
    it.allocate_tensors()
    return it


def quant_in(d, x):
    scale, zp = d["quantization"]
    if d["dtype"] == np.float32 or scale == 0:
        return x.astype(d["dtype"])
    return np.clip(np.round(x / scale + zp), np.iinfo(d["dtype"]).min, np.iinfo(d["dtype"]).max).astype(d["dtype"])


def deq(d, y):
    scale, zp = d["quantization"]
    return y.astype(np.float32) if scale == 0 else (y.astype(np.float32) - zp) * scale


def run(it, x):
    d = it.get_input_details()[0]
    it.set_tensor(d["index"], quant_in(d, x))
    t0 = time.perf_counter()
    it.invoke()
    ms = (time.perf_counter() - t0) * 1000
    return [(o["name"], deq(o, it.get_tensor(o["index"]))) for o in it.get_output_details()], ms


def describe(it):
    f = lambda ds: [{"name": d["name"], "shape": d["shape"].tolist(), "dtype": d["dtype"].__name__,
                     "quant": [float(d["quantization"][0]), int(d["quantization"][1])]} for d in ds]
    return {"inputs": f(it.get_input_details()), "outputs": f(it.get_output_details())}


def yolo(path, img, names, delegate, threads):
    it = interpreter(path, delegate, threads)
    lb, s, px, py = letterbox(img, 640)
    outs, ms = run(it, (np.asarray(lb, np.float32) / 255.0)[None])
    out = outs[0][1][0]
    norm = float(np.abs(out[:, :4]).max()) <= 2.0  # normalised 0..1 (Ultralytics TFLite) vs letterbox pixels (ONNX)
    k = 640.0 if norm else 1.0
    w, h = img.size
    dets = []
    for x1, y1, x2, y2, score, cls in out:
        if score < 0.25:
            continue
        box = [max(0.0, min(1.0, float(v))) for v in ((x1 * k - px) / s / w, (y1 * k - py) / s / h, (x2 * k - px) / s / w, (y2 * k - py) / s / h)]
        dets.append({"label": names[int(round(cls))], "score": round(float(score), 4), "box": [round(b, 4) for b in box]})
    return {"io": describe(it), "boxesNormalised": norm, "invokeMs": round(ms, 1), "detections": sorted(dets, key=lambda d: -d["score"])}


def rfdetr(path, img, id2label, delegate, threads):
    it = interpreter(path, delegate, threads)
    a = (np.asarray(img.resize((384, 384), Image.BILINEAR), np.float32) / 255.0 - np.array(MEAN, np.float32)) / np.array(STD, np.float32)
    outs, ms = run(it, a[None])
    by_last = {o.shape[-1]: o for _, o in outs}
    logits, boxes = by_last[91][0], by_last[4][0]
    prob = 1 / (1 + np.exp(-logits))
    flat = prob.reshape(-1)
    dets = []
    for i in np.argsort(-flat)[:300]:
        if flat[i] < 0.5:
            break
        q, c = divmod(int(i), prob.shape[1])
        cx, cy, bw, bh = boxes[q]
        box = [max(0.0, min(1.0, float(v))) for v in (cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2)]
        dets.append({"label": id2label.get(str(c), f"class{c}"), "score": round(float(flat[i]), 4), "box": [round(b, 4) for b in box]})
    return {"io": describe(it), "invokeMs": round(ms, 1), "detections": dets}


def iou(a, b):
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter + 1e-9)


def parity(test, ref):
    """Greedy IoU match of `test` to `ref` detections (same label); returns max |score| and max |box corner| delta."""
    used, ds, db, unmatched = set(), 0.0, 0.0, 0
    for r in ref:
        best = max(((iou(r["box"], t["box"]), j) for j, t in enumerate(test) if j not in used and t["label"] == r["label"]), default=(0, -1))
        if best[0] < 0.5:
            unmatched += 1
            continue
        used.add(best[1])
        t = test[best[1]]
        ds = max(ds, abs(t["score"] - r["score"]))
        db = max(db, max(abs(p - q) for p, q in zip(t["box"], r["box"])))
    return {"ref": len(ref), "test": len(test), "matched": len(ref) - unmatched, "maxScoreDelta": round(ds, 4), "maxBoxDelta": round(db, 4)}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("--yolo")
    ap.add_argument("--rfdetr")
    ap.add_argument("--onnx-yolo")
    ap.add_argument("--onnx-rfdetr")
    ap.add_argument("--rfdetr-config", default="/tmp/rfdetr-nano-config.json", help="HF config.json of onnx-community/rfdetr_nano-ONNX (id2label)")
    ap.add_argument("--delegate", choices=["xnnpack", "none"], default="xnnpack")
    ap.add_argument("--threads", type=int, default=4)
    a = ap.parse_args()
    img = Image.open(a.image).convert("RGB")
    if a.yolo:
        # COCO80 names from the metadata.json that Ultralytics appends to the .tflite as a zip member
        with zipfile.ZipFile(a.yolo) as z:
            meta = json.loads(z.read("metadata.json"))
        names = [meta["names"][str(i)] for i in range(len(meta["names"]))]
        r = yolo(a.yolo, img, names, a.delegate, a.threads)
        print("yolo-tflite", json.dumps(r))
        if a.onnx_yolo:
            import onnx_reference
            ref = onnx_reference.yolo(a.onnx_yolo, img)
            print("yolo-onnx", json.dumps(ref))
            print("yolo-parity", json.dumps(parity(r["detections"], ref)))
    if a.rfdetr:
        id2label = json.load(open(a.rfdetr_config))["id2label"]
        r = rfdetr(a.rfdetr, img, id2label, a.delegate, a.threads)
        print("rfdetr-tflite", json.dumps(r))
        if a.onnx_rfdetr:
            import onnx_reference
            ref = onnx_reference.rfdetr(a.onnx_rfdetr, img, config=a.rfdetr_config)
            print("rfdetr-onnx", json.dumps(ref))
            print("rfdetr-parity", json.dumps(parity(r["detections"], ref)))
