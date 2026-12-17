"""Host parity check for embedding exports of BAAI/bge-small-en-v1.5 (custom-model comparison, 2026-12-16).

  python -I embed_parity.py ref  --model <hf dir> --texts texts.json --out ref.npy   # transformers, CLS pooling, L2 norm
  python -I embed_parity.py gguf --model x.gguf   --texts texts.json --ref ref.npy
  python -I embed_parity.py onnx --model model.onnx --tokenizer <hf dir> --texts texts.json --ref ref.npy
  python -I embed_parity.py pte  --model x.pte --tokenizer <hf dir> --texts texts.json --ref ref.npy [--seq 128]

Each check prints the minimum cosine similarity to the source vector over the texts and the largest
difference in the text-to-text similarity matrix.
"""
import argparse
import json
import sys

import numpy as np


def norm(x):
    x = np.asarray(x, dtype=np.float64)
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


def report(name, ref, out):
    ref, out = norm(ref), norm(out)
    cos = (ref * out).sum(-1)
    print(f"{name}: dim {out.shape[1]}, min cosine to the source {cos.min():.5f} (mean {cos.mean():.5f}), "
          f"max |d| of the {len(ref)}x{len(ref)} similarity matrix {np.abs(ref @ ref.T - out @ out.T).max():.5f}")


def cmd_ref(a):
    import torch
    from transformers import AutoModel, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(a.model)
    m = AutoModel.from_pretrained(a.model).eval()
    texts = json.load(open(a.texts))
    with torch.no_grad():
        e = m(**tok(texts, padding=True, truncation=True, return_tensors="pt")).last_hidden_state[:, 0]
    np.save(a.out, norm(e.numpy()))
    print("ref", e.shape)


def cmd_gguf(a):
    from llama_cpp import Llama

    llm = Llama(model_path=a.model, embedding=True, n_gpu_layers=0, verbose=False)
    out = [llm.embed(t) for t in json.load(open(a.texts))]
    report(a.model.split("/")[-1], np.load(a.ref), out)


def cmd_onnx(a):
    import onnxruntime as ort
    from tokenizers import Tokenizer

    tok = Tokenizer.from_file(a.tokenizer + "/tokenizer.json")
    s = ort.InferenceSession(a.model, providers=["CPUExecutionProvider"])
    names = [i.name for i in s.get_inputs()]
    out = []
    for t in json.load(open(a.texts)):
        e = tok.encode(t)
        feed = {"input_ids": [e.ids], "attention_mask": [e.attention_mask], "token_type_ids": [e.type_ids]}
        y = s.run(None, {k: np.array(v, dtype=np.int64) for k, v in feed.items() if k in names})[0]
        out.append(y[0, 0] if y.ndim == 3 else y[0])
    report(a.model.split("/")[-1], np.load(a.ref), out)


def cmd_pte(a):
    import torch
    from executorch.runtime import Runtime
    from tokenizers import Tokenizer

    try:  # embedding_byte / embedding_4bit kernels are not in the default Python runtime
        import executorch.kernels.quantized  # noqa: F401
    except Exception as e:  # noqa: BLE001
        print("note: quantized kernels not imported:", e)
    tok = Tokenizer.from_file(a.tokenizer + "/tokenizer.json")
    method = Runtime.get().load_program(a.model).load_method("forward")
    out = []
    for t in json.load(open(a.texts)):
        e = tok.encode(t)
        # the RNE text-embedding contract: the graph adds [CLS] / [SEP] itself, so strip them here
        ids, mask = e.ids[1:-1][: a.seq], e.attention_mask[1:-1][: a.seq]
        if a.pad:
            ids, mask = ids + [0] * (a.seq - len(ids)), mask + [0] * (a.seq - len(mask))
        y = method.execute([torch.tensor([ids], dtype=torch.long), torch.tensor([mask], dtype=torch.long)])[0].numpy()
        out.append(y[0, 0] if y.ndim == 3 else y.reshape(-1))
    report(a.model.split("/")[-1], np.load(a.ref), out)


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    for n in ("ref", "gguf", "onnx", "pte"):
        q = sp.add_parser(n); q.add_argument("--model", required=True); q.add_argument("--texts", required=True)
        if n == "ref":
            q.add_argument("--out", required=True)
        else:
            q.add_argument("--ref", required=True)
        if n in ("onnx", "pte"):
            q.add_argument("--tokenizer", required=True)
        if n == "pte":
            q.add_argument("--seq", type=int, default=128); q.add_argument("--pad", action="store_true")
    a = p.parse_args()
    globals()["cmd_" + a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
