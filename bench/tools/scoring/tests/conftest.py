import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from scoring.common import Ctx, load_results, run_task  # noqa: E402

FIX = HERE / "fixtures"
DATASET_ROOT = FIX / "datasets"
STRUCTURED_ROOT = FIX / "structured-output"


def result_json(family, dataset, item_id, output, adapter="tool-x/fam", repeat=None, error=None, model="m1",
                backend="cpu", phone="Phone A", model_name="Model One", input_params=None):
    d = {
        "schemaVersion": "1.0.0", "runId": f"r-{dataset}-{item_id}-{(repeat or {}).get('index', 0)}-{adapter}",
        "planId": "plan-test", "adapterId": adapter, "tool": adapter.split("/")[0], "toolVersion": "1.0.0",
        "variant": "main", "family": family,
        "model": {"id": model, "name": model_name, "file": "f", "sha256": "unverified", "bytes": 1},
        "phone": {"platform": "android", "model": phone, "os": "Android", "osVersion": "16", "isSimulator": False},
        "backend": {"kind": backend}, "mode": "measure",
        "input": {"id": f"{dataset}:{item_id}", "dataset": dataset},
        "timing": {"e2eMs": 1.0}, "sanity": "skipped", "ts": "2026-11-10T00:00:00Z",
    }
    if repeat is not None:
        d["repeat"] = repeat
    if input_params:
        d["input"]["params"] = input_params
    if output is not None:
        d["output"] = output
    if error:
        d["error"] = {"message": error, "phase": "run"}
    return d


class Runs:
    def __init__(self, root: Path):
        self.root = root
        self.n = 0

    def add(self, *a, **k):
        d = result_json(*a, **k)
        self.n += 1
        p = self.root / f"{self.n:04d}.json"
        p.write_text(json.dumps(d))
        return p

    def score(self, task, **opts):
        results, _ = load_results([str(self.root)])
        ctx = Ctx(dataset_root=DATASET_ROOT, structured_root=STRUCTURED_ROOT, results_roots=[self.root],
                  options=opts)
        entries, skipped = run_task(task, results, ctx)
        return {(e["dataset"], e["subset"], e["system"]["adapterId"]): e for e in entries}


@pytest.fixture
def runs(tmp_path):
    return Runs(tmp_path)


def metric(entry, name):
    return entry["metrics"][name]["value"]
