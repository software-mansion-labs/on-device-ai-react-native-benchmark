"""Host parity check for YOLO26n exports (custom-model comparison, 2026-12-16).

Each sub-command runs one runtime on the same letterboxed inputs and writes a canonical .npz
(dets[N, 300, 6] = x1, y1, x2, y2 in 640-letterbox pixels, score, class). `compare` reports
the difference against a reference .npz. Run each sub-command with the venv that has the runtime:

  python -I yolo_parity.py inputs  --out in.npz IMG [IMG ...]
  python -I yolo_parity.py torch   --pt yolo26n.pt        --inputs in.npz --out torch.npz
  python -I yolo_parity.py pte     --model x.pte          --inputs in.npz --out pte.npz
  python -I yolo_parity.py onnx    --model yolo26n.onnx   --inputs in.npz --out onnx.npz
  python -I yolo_parity.py tflite  --model x.tflite       --inputs in.npz --out tfl.npz
  python -I yolo_parity.py compare ref.npz other.npz [--thr 0.25]
"""
import argparse
import sys
import time

import numpy as np

SIZE = 640


def letterbox(path):
    from PIL import Image

    im = Image.open(path).convert("RGB")
    w, h = im.size
    s = min(SIZE / w, SIZE / h)
    nw, nh = int(round(w * s)), int(round(h * s))
    canvas = Image.new("RGB", (SIZE, SIZE), (114, 114, 114))
    canvas.paste(im.resize((nw, nh), Image.BILINEAR), ((SIZE - nw) // 2, (SIZE - nh) // 2))
    return np.asarray(canvas, dtype=np.float32).transpose(2, 0, 1) / 255.0


def cmd_inputs(a):
    x = np.stack([letterbox(p) for p in a.images]).astype(np.float32)
    np.savez(a.out, x=x, names=np.array(a.images))
    print("inputs", x.shape)


def save(a, dets, ms):
    dets = np.asarray(dets, dtype=np.float32)
    np.savez(a.out, dets=dets)
    n = [(d[:, 4] >= 0.25).sum() for d in dets]
    print(f"{a.cmd}: dets {dets.shape}, >=0.25 per image {n}, median {np.median(ms):.1f} ms per image")


def cmd_torch(a):
    import torch
    from ultralytics import YOLO

    m = YOLO(a.pt).model.eval()
    m.model[-1].export = True
    x = np.load(a.inputs)["x"]
    out, ms = [], []
    with torch.no_grad():
        for xi in x:
            t = time.perf_counter()
            p = m(torch.from_numpy(xi[None]))[0]
            ms.append((time.perf_counter() - t) * 1e3)
            out.append(p.numpy().reshape(300, 6))
    save(a, out, ms)


def cmd_pte(a):
    import torch
    from executorch.runtime import Runtime

    rt = Runtime.get()
    print("backends:", rt.backend_registry.registered_backend_names)
    method = rt.load_program(a.model).load_method("forward")
    x = np.load(a.inputs)["x"]
    out, ms = [], []
    for xi in x:
        t = time.perf_counter()
        boxes, scores, labels = method.execute([torch.from_numpy(xi[None].copy())])
        ms.append((time.perf_counter() - t) * 1e3)
        out.append(np.concatenate([boxes.numpy(), scores.numpy()[:, None], labels.numpy()[:, None]], axis=1))
    save(a, out, ms)


def cmd_onnx(a):
    import onnxruntime as ort

    s = ort.InferenceSession(a.model, providers=["CPUExecutionProvider"])
    name = s.get_inputs()[0].name
    x = np.load(a.inputs)["x"]
    out, ms = [], []
    for xi in x:
        t = time.perf_counter()
        y = s.run(None, {name: xi[None]})[0]
        ms.append((time.perf_counter() - t) * 1e3)
        out.append(y.reshape(300, 6))
    save(a, out, ms)


def cmd_tflite(a):
    from ai_edge_litert.interpreter import Interpreter

    it = Interpreter(model_path=a.model, num_threads=4)
    it.allocate_tensors()
    i, o = it.get_input_details()[0], it.get_output_details()[0]
    x = np.load(a.inputs)["x"]
    out, ms = [], []
    for xi in x:
        t = time.perf_counter()
        it.set_tensor(i["index"], xi.transpose(1, 2, 0)[None])
        it.invoke()
        y = it.get_tensor(o["index"]).reshape(300, 6).copy()
        ms.append((time.perf_counter() - t) * 1e3)
        y[:, :4] *= SIZE  # Ultralytics normalises boxes for tflite
        out.append(y)
    save(a, out, ms)


def iou(b, bs):
    x1 = np.maximum(b[0], bs[:, 0]); y1 = np.maximum(b[1], bs[:, 1])
    x2 = np.minimum(b[2], bs[:, 2]); y2 = np.minimum(b[3], bs[:, 3])
    inter = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    ar = lambda q: (q[..., 2] - q[..., 0]) * (q[..., 3] - q[..., 1])
    return inter / (ar(b) + ar(bs) - inter + 1e-9)


def cmd_compare(a):
    r, o = np.load(a.ref)["dets"], np.load(a.other)["dets"]
    tot = matched = 0
    ds, db, n_other = 0.0, 0.0, 0
    for ri, oi in zip(r, o):
        keep = ri[ri[:, 4] >= a.thr]
        n_other += int((oi[:, 4] >= a.thr).sum())
        for d in keep:
            tot += 1
            same = oi[oi[:, 5] == d[5]]
            if not len(same):
                continue
            j = iou(d[:4], same[:, :4])
            ok = np.where(j >= 0.5)[0]
            if len(ok):
                k = int(ok[np.abs(same[ok, 4] - d[4]).argmin()])  # overlapping same-class row with the closest score
                matched += 1
                ds = max(ds, abs(float(same[k, 4] - d[4])))
                db = max(db, float(np.abs(same[k, :4] - d[:4]).max()))
    raw = float(np.abs(r - o).max())
    print(f"images {len(r)}; ref detections >= {a.thr}: {tot}; matched (same class, IoU >= 0.5): {matched}; "
          f"other detections >= {a.thr}: {n_other}; max |dscore| {ds:.4f}; max |dbox| {db:.3f} px; "
          f"raw max abs diff over all 300 rows {raw:.4f}")


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    q = sp.add_parser("inputs"); q.add_argument("--out", required=True); q.add_argument("images", nargs="+")
    q = sp.add_parser("torch"); q.add_argument("--pt", required=True)
    for n in ("pte", "onnx", "tflite"):
        sp.add_parser(n).add_argument("--model", required=True)
    for n in ("torch", "pte", "onnx", "tflite"):
        sp.choices[n].add_argument("--inputs", required=True); sp.choices[n].add_argument("--out", required=True)
    q = sp.add_parser("compare"); q.add_argument("ref"); q.add_argument("other"); q.add_argument("--thr", type=float, default=0.25)
    a = p.parse_args()
    globals()["cmd_" + a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
