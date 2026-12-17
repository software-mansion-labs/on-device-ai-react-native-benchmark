"""Host check of a .litertlm bundle against the source model (custom-model comparison, 2026-12-16).

LiteRT-LM's Python API has no per-position logits, so this is a free-running greedy comparison:
the exact prompt text of `llm_parity.py ref` (chat template already applied, thinking off) is
prefilled, K tokens are decoded with top_k=1 and the text is compared with the source's greedy
continuation.

  python -I litertlm_check.py --model x.litertlm --ref ref.json [--new 32]
"""
import argparse
import json
import time


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--model", required=True)
    p.add_argument("--ref", required=True)
    p.add_argument("--new", type=int, default=32)
    a = p.parse_args()

    import litert_lm

    litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
    items = json.load(open(a.ref))
    t0 = time.perf_counter()
    engine = litert_lm.Engine(a.model, backend=litert_lm.Backend.CPU())
    print(f"load {time.perf_counter() - t0:.1f} s")
    same = first = 0
    for it in items:
        s = engine.create_session(apply_prompt_template=False, max_output_tokens=a.new,
                                  sampler_config=litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=1.0, seed=0))
        s.run_prefill([it["text"]])
        r = s.run_decode()
        out = "".join(getattr(r, "texts", None) or [str(r)])
        s.close()
        ref = it["gen_text"]
        rw, ow = ref.split(), out.split()
        k = 0
        while k < min(len(rw), len(ow)) and rw[k] == ow[k]:
            k += 1
        same += int(out.strip() == ref.strip() or (k == len(rw)) or (k == len(ow) and k > 0))
        first += int(k > 0)
        print(f"- {it['prompt']!r}\n    src: {ref!r}\n    out: {out!r}\n    common word prefix {k}/{len(rw)}")
    print(f"{a.model.split('/')[-1]}: continuation equal to the source up to the shorter length in {same}/{len(items)} prompts; "
          f"first word identical in {first}/{len(items)}")


if __name__ == "__main__":
    main()
