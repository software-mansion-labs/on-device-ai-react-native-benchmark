"""Host parity check for LLM exports of Qwen3 1.7B (custom-model comparison, 2026-12-16).

`ref` runs the source checkpoint (Hugging Face safetensors, transformers, fp32, greedy) on a few chat
prompts and stores prompt ids + the greedy continuation. The other sub-commands feed the SAME token
sequence (teacher forcing) to an exported file and report how often its top-1 next token equals the
source's, per position (N prompts x K new tokens).

  python -I llm_parity.py ref  --model <hf dir>  --prompts prompts.json --out ref.json [--new 32]
  python -I llm_parity.py gguf --model x.gguf    --ref ref.json
  python -I llm_parity.py pte  --model x.pte     --ref ref.json

`ref.json` also keeps the decoded continuation so a generation-only runtime (LiteRT-LM) can be
compared by text (litertlm_check.py).
"""
import argparse
import json
import sys
import time

import numpy as np


def cmd_ref(a):
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(a.model)
    model = AutoModelForCausalLM.from_pretrained(a.model, torch_dtype=torch.float32).eval()
    items = []
    for p in json.load(open(a.prompts)):
        text = tok.apply_chat_template([{"role": "user", "content": p}], tokenize=False,
                                       add_generation_prompt=True, enable_thinking=False)
        ids = tok(text, return_tensors="pt").input_ids
        with torch.no_grad():
            out = model.generate(ids, max_new_tokens=a.new, do_sample=False, temperature=None, top_p=None, top_k=None)
        gen = out[0, ids.shape[1]:].tolist()
        items.append({"prompt": p, "text": text, "input_ids": ids[0].tolist(), "gen_ids": gen,
                      "gen_text": tok.decode(gen, skip_special_tokens=True)})
        print(repr(p), "->", repr(items[-1]["gen_text"]))
    json.dump(items, open(a.out, "w"), indent=1)


def report(name, items, preds):
    tot = hit = first = 0
    for it, pr in zip(items, preds):
        g = it["gen_ids"]
        n = min(len(g), len(pr))
        hit += sum(int(x == y) for x, y in zip(g[:n], pr[:n]))
        tot += n
        first += int(g[0] == pr[0])
    print(f"{name}: top-1 agreement with the source {hit}/{tot} = {100 * hit / tot:.1f} %; "
          f"first new token identical in {first}/{len(items)} prompts")


def cmd_gguf(a):
    from llama_cpp import Llama

    items = json.load(open(a.ref))
    llm = Llama(model_path=a.model, n_ctx=1024, logits_all=True, n_gpu_layers=0, verbose=False)
    preds = []
    for it in items:
        seq = it["input_ids"] + it["gen_ids"][:-1]
        llm.reset()
        llm.eval(seq)
        logits = np.array(llm.scores[: len(seq)])
        preds.append(logits[len(it["input_ids"]) - 1:].argmax(-1).tolist())
    report(a.model.split("/")[-1], items, preds)


def cmd_pte(a):
    import torch
    from executorch.runtime import Runtime

    try:  # custom LLM ops (llama::update_cache, custom_sdpa) and quantized kernels
        import executorch.extension.llm.custom_ops.custom_ops  # noqa: F401
        import executorch.kernels.quantized  # noqa: F401
    except Exception as e:  # noqa: BLE001
        print("note: optional op libraries not imported:", e)
    items = json.load(open(a.ref))
    program = Runtime.get().load_program(a.model)
    preds = []
    t0 = time.perf_counter()
    for it in items:
        method = program.load_method("forward")  # fresh KV cache per prompt
        ids, gen = it["input_ids"], it["gen_ids"]
        out = method.execute([torch.tensor([ids], dtype=torch.long), torch.tensor([0], dtype=torch.long)])
        pr = [int(out[0].reshape(-1).argmax())]
        pos = len(ids)
        for t in gen[:-1]:
            out = method.execute([torch.tensor([[t]], dtype=torch.long), torch.tensor([pos], dtype=torch.long)])
            pr.append(int(out[0].reshape(-1).argmax()))
            pos += 1
        preds.append(pr)
    print(f"{time.perf_counter() - t0:.1f} s")
    report(a.model.split("/")[-1], items, preds)


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    q = sp.add_parser("ref"); q.add_argument("--prompts", required=True); q.add_argument("--out", required=True)
    q.add_argument("--new", type=int, default=32); q.add_argument("--model", required=True)
    for n in ("gguf", "pte"):
        q = sp.add_parser(n); q.add_argument("--model", required=True); q.add_argument("--ref", required=True)
    a = p.parse_args()
    globals()["cmd_" + a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
