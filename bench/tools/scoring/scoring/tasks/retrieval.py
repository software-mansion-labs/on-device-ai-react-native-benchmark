"""SciFact retrieval (plan 3.5): nDCG@10 and recall@10 from vectors exported by the embed adapters.

Vectors per result (family embed, dataset scifact), any of:
- `output.vectors`: list of float lists, with `output.ids` (item ids, same order) for batches;
- `output.vector` / `output.embedding`: one float list for the item in `input.id`;
- `output.vectorsPath`: a file pulled from the phone, resolved like TTS audio (basename under the result dir,
  `vectors/` or anywhere under the results roots): `.npy`, or raw little-endian float32 (`.f32` / `.bin`) of
  shape (len(ids), output.dim).
Item ids: `doc-<corpusId>` (5,183 abstracts) and `claim-<claimId>` (300 claims) as in manifests/scifact.json.
Scoring: cosine similarity (vectors L2-normalised), exhaustive ranking of every corpus doc that has a vector,
top-100 run handed to pytrec_eval (`ndcg_cut_10`, `recall_10`) with qrels `raw/scifact/beir/qrels/test.tsv`
(default; `--qrels evidence` = stricter `evidence.tsv`). One row per qrels query; a query without a vector scores 0.
"""
from __future__ import annotations


import numpy as np

from ..common import Ctx, Result, Task, mean, read_tsv, resolve_artifact, split_input_id


def vectors_of(result: Result, ctx: Ctx) -> tuple[list[str], np.ndarray] | None:
    out = result.output
    if not isinstance(out, dict):
        return None
    _, iid = split_input_id(result.data)
    ids = out.get("ids")
    arr = None
    if isinstance(out.get("vectors"), list):
        arr = np.asarray(out["vectors"], dtype=np.float32)
    elif isinstance(out.get("vector"), list) or isinstance(out.get("embedding"), list):
        arr = np.asarray(out.get("vector") or out.get("embedding"), dtype=np.float32)[None, :]
    elif isinstance(out.get("vectorsPath"), str):
        p = resolve_artifact(out["vectorsPath"], result, ctx.results_roots, ("vectors", "embeddings"))
        if p is None:
            return None
        if p.suffix == ".npy":
            arr = np.load(p, allow_pickle=False).astype(np.float32)
        else:
            dim = int(out.get("dim") or 0)
            flat = np.fromfile(p, dtype="<f4")
            if dim <= 0 or flat.size % dim:
                return None
            arr = flat.reshape(-1, dim)
    if arr is None or arr.ndim != 2:
        return None
    if ids is None:
        ids = [iid] if arr.shape[0] == 1 else None
    if ids is None or len(ids) != arr.shape[0]:
        return None
    ids = [str(i).split(":", 1)[1] if str(i).startswith("scifact:") else str(i) for i in ids]
    return ids, arr


class Retrieval(Task):
    name = "retrieval"
    families = ("embed",)
    datasets = ("scifact",)
    repeats = "first"
    filter_unknown = False   # doc / batch results are not gold keys (gold = qrels queries)
    metrics = {
        "ndcg@10": {"higherIsBetter": True, "primary": True, "unit": "fraction"},
        "recall@10": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
        "corpusCoverage": {"higherIsBetter": True, "primary": False, "unit": "fraction"},
    }

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        qname = {"test": "test.tsv", "evidence": "evidence.tsv"}[ctx.options.get("qrels", "test")]
        beir = ctx.dataset_root / "raw" / "scifact" / "beir"
        qrels: dict[str, dict[str, int]] = {}
        for r in read_tsv(beir / "qrels" / qname):
            qrels.setdefault(f"claim-{r['query-id']}", {})[f"doc-{r['corpus-id']}"] = int(r["score"])
        n_docs = sum(1 for line in open(beir / "corpus.jsonl") if line.strip())
        return {q: {"qrels": rel, "nDocs": n_docs} for q, rel in qrels.items()}

    def score_system(self, results: list[Result], gold: dict, ctx: Ctx, dataset: str) -> list[dict]:
        import pytrec_eval

        vecs: dict[str, np.ndarray] = {}
        for r in sorted(results, key=lambda r: r.repeat_index):
            got = vectors_of(r, ctx)
            if got is None:
                continue
            for i, v in zip(*got):
                vecs.setdefault(i, v)
        doc_ids = [i for i in vecs if i.startswith("doc-")]
        n_docs = next(iter(gold.values()))["nDocs"] if gold else 0
        cov = len(doc_ids) / n_docs if n_docs else 0.0
        rows = []
        if not doc_ids:
            D = None
        else:
            D = np.stack([vecs[i] for i in doc_ids])
            D = D / np.maximum(np.linalg.norm(D, axis=1, keepdims=True), 1e-12)
        run, qrels = {}, {}
        for q, g in gold.items():
            qrels[q] = g["qrels"]
            if q not in vecs or D is None or vecs[q].shape[0] != D.shape[1]:
                continue
            qv = vecs[q] / max(float(np.linalg.norm(vecs[q])), 1e-12)
            sims = D @ qv
            top = np.argsort(-sims, kind="stable")[:100]
            run[q] = {doc_ids[j]: float(sims[j]) for j in top}
        ev = pytrec_eval.RelevanceEvaluator(qrels, {"ndcg_cut.10", "recall.10"})
        res = ev.evaluate(run) if run else {}
        for q in gold:
            if q in res:
                rows.append({"id": q, "ndcg10": res[q]["ndcg_cut_10"], "recall10": res[q]["recall_10"],
                             "corpusCoverage": cov, "failure": None, "repeats": 1})
            else:
                rows.append({"id": q, "ndcg10": 0.0, "recall10": 0.0, "corpusCoverage": cov,
                             "failure": "no-query-vector", "repeats": 1})
        # a query only counts as "present" when we saw any vector at all for this system
        return rows if vecs else []

    def aggregate(self, rows):
        return {"ndcg@10": mean(r["ndcg10"] for r in rows), "recall@10": mean(r["recall10"] for r in rows),
                "corpusCoverage": rows[0]["corpusCoverage"] if rows else None}

    def flags(self, entry):
        c = entry["metrics"]["corpusCoverage"]["value"]
        return [] if c == 1.0 else [{"id": "corpus-incomplete", "rule": "every corpus doc has a vector",
                                     "threshold": 1.0, "value": c, "pass": False}]
