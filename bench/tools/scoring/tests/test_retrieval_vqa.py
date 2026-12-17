import math

import numpy as np
import pytest

from conftest import metric
from scoring.tasks.retrieval import Retrieval
from scoring.tasks.textvqa import TextVqa

E = np.eye(4).tolist()
DOCS = {"doc-10": E[0], "doc-11": E[1], "doc-12": E[2], "doc-13": E[3]}


def _add_corpus(runs, adapter):
    # docs as one batch result with ids, queries one per result
    runs.add("embed", "scifact", "batch-0", {"ids": list(DOCS), "vectors": list(DOCS.values()), "dim": 4}, adapter=adapter)


def test_retrieval_gold_perturbed_malformed(runs):
    _add_corpus(runs, "gold/embed")
    runs.add("embed", "scifact", "claim-1", {"vector": [1, 0, 0, 0]}, adapter="gold/embed")
    runs.add("embed", "scifact", "claim-2", {"vectors": [[0, 0, 1, 1]], "ids": ["scifact:claim-2"]}, adapter="gold/embed")
    _add_corpus(runs, "pert/embed")
    runs.add("embed", "scifact", "claim-1", {"vector": [1, 0, 0, 0]}, adapter="pert/embed")
    runs.add("embed", "scifact", "claim-2", {"vector": [0, 1, 0.5, 0.4]}, adapter="pert/embed")
    _add_corpus(runs, "bad/embed")
    runs.add("embed", "scifact", "claim-1", {"dim": 4, "head": [1, 0]}, adapter="bad/embed")   # smoke shape: no vectors
    runs.add("embed", "scifact", "claim-2", {"vector": [0, 0, 1, 1]}, adapter="bad/embed")
    e = runs.score(Retrieval())
    g = e[("scifact", "all", "gold/embed")]
    assert metric(g, "ndcg@10") == pytest.approx(1.0) and metric(g, "recall@10") == 1.0
    assert metric(g, "corpusCoverage") == 1.0 and not g["flags"]
    # query 2 ranks 11, 12, 13: DCG = 1/log2(3) + 1/log2(4), IDCG = 1 + 1/log2(3)
    nd2 = (1 / math.log2(3) + 0.5) / (1 + 1 / math.log2(3))
    p = e[("scifact", "all", "pert/embed")]
    assert metric(p, "ndcg@10") == pytest.approx((1 + nd2) / 2, abs=1e-4)
    assert metric(p, "recall@10") == 1.0
    b = e[("scifact", "all", "bad/embed")]
    assert metric(b, "ndcg@10") == pytest.approx(0.5) and b["n"]["failed"] == 1


def test_retrieval_vectors_file(runs):
    vec_dir = runs.root / "vectors"
    vec_dir.mkdir()
    np.asarray(list(DOCS.values()), dtype="<f4").tofile(vec_dir / "docs.f32")
    np.save(vec_dir / "q.npy", np.asarray([[1, 0, 0, 0], [0, 0, 1, 1]], dtype=np.float32))
    runs.add("embed", "scifact", "batch-0", {"ids": list(DOCS), "vectorsPath": "/data/x/vectors/docs.f32", "dim": 4})
    runs.add("embed", "scifact", "batch-1", {"ids": ["claim-1", "claim-2"], "vectorsPath": "/var/x/q.npy", "dim": 4})
    e = runs.score(Retrieval())
    assert metric(e[("scifact", "all", "tool-x/fam")], "ndcg@10") == pytest.approx(1.0)


def test_textvqa_gold_perturbed_malformed(runs):
    runs.add("vlm", "textvqa", "1", {"text": "Dumbledore."}, adapter="gold/vlm")
    runs.add("vlm", "textvqa", "2", {"text": "20"}, adapter="gold/vlm")
    runs.add("vlm", "textvqa", "1", {"text": "<think>hm</think> dumbledore"}, adapter="pert/vlm")
    runs.add("vlm", "textvqa", "2", {"text": "25"}, adapter="pert/vlm")      # 2 of 10 annotators -> 0.6
    runs.add("vlm", "textvqa", "1", {"answer": "dumbledore"}, adapter="bad/vlm")
    runs.add("vlm", "textvqa", "2", {"text": "twenty"}, adapter="bad/vlm")   # 1 of 10 -> 0.3
    e = runs.score(TextVqa())
    assert metric(e[("textvqa", "all", "gold/vlm")], "accuracy") == 1.0
    assert metric(e[("textvqa", "all", "pert/vlm")], "accuracy") == pytest.approx(0.8)
    b = e[("textvqa", "all", "bad/vlm")]
    assert metric(b, "accuracy") == pytest.approx(0.15) and b["n"]["failed"] == 1
