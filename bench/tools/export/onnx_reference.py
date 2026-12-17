"""Host reference for the B4 ONNX vision models (onnxruntime CPU, Python).

Runs YOLO26n and RF-DETR Nano ONNX on the smoke image with the same pre/post-processing as
bench/packages/vision-pre-post (letterbox 640 / stretch 384, NCHW float32) and prints the detections, so the
on-device adapters (onnxruntime-react-native) can be compared against a known-good host run.

Usage (venv: bench/tools/export/.venv, `uv pip install onnxruntime==1.24.3 numpy pillow onnx`):
  .venv/bin/python -I onnx_reference.py <yolo26n.onnx> <rfdetr model.onnx> <image.jpg> [--no-norm]
"""
import json
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image

COCO80 = None


def letterbox(img: Image.Image, size: int):
    w, h = img.size
    s = min(size / w, size / h)
    nw, nh = round(w * s), round(h * s)
    px, py = (size - nw) // 2, (size - nh) // 2
    canvas = Image.new("RGB", (size, size), (114, 114, 114))
    canvas.paste(img.resize((nw, nh), Image.BILINEAR), (px, py))
    return canvas, s, px, py


def to_nchw(img: Image.Image, mean=None, std=None):
    a = np.asarray(img, dtype=np.float32) / 255.0
    if mean is not None:
        a = (a - np.array(mean, np.float32)) / np.array(std, np.float32)
    return a.transpose(2, 0, 1)[None].copy()


def yolo(path, img):
    sess = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
    names = eval(sess.get_modelmeta().custom_metadata_map["names"])  # noqa: S307 (own file, trusted metadata)
    lb, s, px, py = letterbox(img, 640)
    out = sess.run(None, {"images": to_nchw(lb)})[0][0]
    w, h = img.size
    dets = []
    for x1, y1, x2, y2, score, cls in out:
        if score < 0.25:
            continue
        box = [max(0.0, min(1.0, float(v))) for v in ((x1 - px) / s / w, (y1 - py) / s / h, (x2 - px) / s / w, (y2 - py) / s / h)]
        dets.append({"label": names[int(cls)], "score": round(float(score), 4), "box": [round(b, 4) for b in box]})
    return dets


def rfdetr(path, img, norm=True, config="/tmp/rfdetr-nano-config.json"):
    id2label = json.load(open(config))["id2label"]
    sess = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
    x = to_nchw(img.resize((384, 384), Image.BILINEAR), *(([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]) if norm else (None, None)))
    boxes, logits = sess.run(["pred_boxes", "logits"], {"pixel_values": x})
    prob = 1 / (1 + np.exp(-logits[0]))  # [300, 91]
    flat = prob.reshape(-1)
    top = np.argsort(-flat)[:300]
    dets = []
    for i in top:
        q, c = divmod(int(i), prob.shape[1])
        if flat[i] < 0.5:
            break
        cx, cy, bw, bh = boxes[0][q]
        box = [max(0, min(1, float(v))) for v in (cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2)]
        dets.append({"label": id2label.get(str(c), f"class{c}"), "score": round(float(flat[i]), 4), "box": [round(b, 4) for b in box]})
    return dets


if __name__ == "__main__":
    yp, rp, ip = sys.argv[1:4]
    img = Image.open(ip).convert("RGB")
    print("yolo26n", json.dumps(yolo(yp, img)))
    print("rfdetr", json.dumps(rfdetr(rp, img, norm="--no-norm" not in sys.argv)))
