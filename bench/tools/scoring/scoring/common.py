"""Shared plumbing for all scorers: result loading, gold join, repeat handling, bootstrap, report shape.

A *system* is one scored configuration: adapter + tool version + model + backend + phone. Every task groups the
result JSONs by system and by (dataset, subset), joins them with gold by item id, scores every item, aggregates
and bootstraps a 95 % CI over items (1000 resamples, seed 0, percentile method).
"""
from __future__ import annotations

import glob
import json
import math
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Iterable

import numpy as np

SCORER_VERSION = "1.0.0"
REPORT_SCHEMA = "bench-scores/1.0.0"

PKG_DIR = Path(__file__).resolve().parent            # bench/tools/scoring/scoring
SCORING_DIR = PKG_DIR.parent                          # bench/tools/scoring
BENCH_DIR = SCORING_DIR.parents[1]                    # bench
DEFAULT_DATASET_ROOT = BENCH_DIR / "data" / "datasets"
DEFAULT_STRUCTURED_ROOT = BENCH_DIR / "data" / "structured-output"
CACHE_DIR = Path(os.environ.get("BENCH_SCORING_CACHE", SCORING_DIR / ".cache"))

# Model downloads of the TTS scorer (faster-whisper, UTMOSv2 + its wav2vec2 / timm backbones) stay in .cache/.
# Must be set before huggingface_hub / torch are imported (they read these at import time).
os.environ.setdefault("HF_HOME", str(CACHE_DIR / "huggingface"))
os.environ.setdefault("TORCH_HOME", str(CACHE_DIR / "torch"))
os.environ.setdefault("UTMOSV2_CHACHE", str(CACHE_DIR / "utmosv2"))  # sic, upstream's env var name

BOOTSTRAP_RESAMPLES = 1000
BOOTSTRAP_SEED = 0


# --------------------------------------------------------------------------------------------- results

@dataclass
class Result:
    data: dict
    path: Path
    sysd: dict | None = None      # system_of() with the run's backend defaults, set by load_results

    @property
    def system(self) -> dict:
        return self.sysd if self.sysd is not None else system_of(self.data)

    @property
    def output(self) -> Any:
        return self.data.get("output")

    @property
    def error(self) -> dict | None:
        return self.data.get("error")

    @property
    def warmup(self) -> bool:
        return bool((self.data.get("repeat") or {}).get("warmup", False))

    @property
    def repeat_index(self) -> int:
        return int((self.data.get("repeat") or {}).get("index", 0))

    @property
    def family(self) -> str:
        return self.data.get("family", "")


def _iter_json_files(specs: Iterable[str]) -> list[Path]:
    out: list[Path] = []
    for spec in specs:
        p = Path(spec)
        if p.is_dir():
            out.extend(sorted(p.rglob("*.json")))
        elif p.is_file():
            out.append(p)
        else:
            out.extend(Path(x) for x in sorted(glob.glob(spec, recursive=True)) if x.endswith(".json"))
    seen, uniq = set(), []
    for p in out:
        rp = p.resolve()
        if rp not in seen:
            seen.add(rp)
            uniq.append(p)
    return uniq


def load_results(specs: Iterable[str]) -> tuple[list[Result], dict]:
    """Loads every result JSON under the given dirs / globs / files. Non-result JSONs are counted and skipped."""
    results: list[Result] = []
    stats = {"files": 0, "notResult": 0, "unreadable": 0, "warmupSkipped": 0}
    datas: list[dict] = []        # warm-ups included: they tell which backend an errored result's step ran on
    for p in _iter_json_files(specs):
        stats["files"] += 1
        try:
            d = json.loads(p.read_text())
        except Exception:
            stats["unreadable"] += 1
            continue
        if not (isinstance(d, dict) and "family" in d and "adapterId" in d and isinstance(d.get("input"), dict)):
            stats["notResult"] += 1
            continue
        datas.append(d)
        r = Result(d, p)
        if r.warmup:
            stats["warmupSkipped"] += 1
            continue
        results.append(r)
    defaults = backend_defaults(datas)
    for r in results:
        r.sysd = system_of(r.data, defaults)
    return results, stats


def split_input_id(data: dict) -> tuple[str | None, str]:
    """(datasetKey, itemId) for a result.

    Convention for measurement runs: `input.id = "<datasetKey>:<itemId>"` and `input.dataset = "<datasetKey>"`.
    Either one is enough: `input.dataset` wins; a `<datasetKey>:` prefix on `input.id` is stripped when present.
    """
    inp = data.get("input") or {}
    iid = str(inp.get("id", ""))
    ds = inp.get("dataset")
    if ds:
        if iid.startswith(ds + ":"):
            iid = iid[len(ds) + 1:]
        return ds, iid
    if ":" in iid:
        ds, rest = iid.split(":", 1)
        return ds, rest
    return None, iid


SYSTEM_FIELDS = ("adapterId", "tool", "toolVersion", "variant", "family", "modelId", "modelName", "quant",
                 "backend", "backendRequested", "platform", "phoneModel", "isSimulator")

UNKNOWN_BACKENDS = (None, "", "unknown")
# `backend.requested` values that mean "no backend was requested" (the adapter default); runanywhere writes
# `default (no accelerator option in the RN load ABI)`. Such a result's system backend is its `backend.kind`.
DEFAULT_REQUEST = re.compile(r"^default(\b|$)", re.IGNORECASE)


def requested_backend(data: dict) -> str | None:
    """Requested backend of a result: `backend.requested` (unless it says `default…`, see DEFAULT_REQUEST), else the
    `<modelId>.<backend>` part of the runId (errored results carry `backend.kind: unknown` and no `requested`), else
    None (= the adapter default)."""
    b = data.get("backend") or {}
    req = b.get("requested")
    if req and not DEFAULT_REQUEST.match(str(req)):
        return req
    mid = (data.get("model") or {}).get("id") or ""
    for part in str(data.get("runId", "")).split("__")[1:]:
        if mid and part.startswith(mid + "."):
            return part[len(mid) + 1:]
    return None


def _backend_ctx(data: dict, req: str | None) -> tuple:
    m = data.get("model") or {}
    ph = data.get("phone") or {}
    return (data.get("adapterId"), data.get("variant"), m.get("id"), ph.get("platform"), ph.get("model"),
            bool(ph.get("isSimulator")), req)


def backend_defaults(datas: Iterable[dict]) -> dict[tuple, str]:
    """(adapter, variant, model, phone, requested backend or None) -> the `backend.kind` the results that ran report
    (most common). Lets an errored result (`kind: unknown`) take the backend name of the step it belongs to, e.g.
    `xnnpack` for an RNE default-backend step."""
    seen: dict[tuple, dict[str, int]] = {}
    for d in datas:
        kind = (d.get("backend") or {}).get("kind")
        if kind in UNKNOWN_BACKENDS:
            continue
        c = seen.setdefault(_backend_ctx(d, requested_backend(d)), {})
        c[kind] = c.get(kind, 0) + 1
    return {k: max(c, key=lambda x: (c[x], x)) for k, c in seen.items()}


def system_of(data: dict, defaults: dict[tuple, str] | None = None) -> dict:
    """The system a result belongs to. `backend` = requested backend (`backend.requested`, else the runId
    `<modelId>.<backend>` segment), else the backend kind (for an errored result with `kind: unknown` the kind the
    step's other results report, see backend_defaults); `backendRequested` = the requested backend or None (adapter
    default). So errored results stay in their real system instead of forming an `unknown` one. `backendKind` (the
    engine actually used, e.g. `metal` for a `gpu` request) is informational and not part of the key."""
    m = data.get("model") or {}
    b = data.get("backend") or {}
    ph = data.get("phone") or {}
    req = requested_backend(data)
    kind = b.get("kind")
    if kind in UNKNOWN_BACKENDS:
        kind = (defaults or {}).get(_backend_ctx(data, req), kind)
    return {
        "adapterId": data.get("adapterId"),
        "tool": data.get("tool"),
        "toolVersion": data.get("toolVersion"),
        "variant": data.get("variant"),
        "family": data.get("family"),
        "modelId": m.get("id"),
        "modelName": m.get("name"),
        "quant": m.get("quant"),
        "backend": req or kind,
        "backendRequested": req,
        "backendKind": kind,
        "platform": ph.get("platform"),
        "phoneModel": ph.get("model"),
        "isSimulator": ph.get("isSimulator"),
    }


def system_key(sysd: dict) -> tuple:
    return tuple(sysd.get(k) for k in SYSTEM_FIELDS)


def backend_label(sysd: dict) -> str:
    """One backend label for every table, chart and deviation line: the system's backend, plus the engine kind in
    parentheses when it differs (`gpu (metal)`)."""
    b, k = sysd.get("backend"), sysd.get("backendKind")
    return f"{b}" + (f" ({k})" if k not in UNKNOWN_BACKENDS and k != b else "")


def system_label(sysd: dict) -> str:
    sim = " sim" if sysd.get("isSimulator") else ""
    return f"{sysd.get('adapterId')} | {sysd.get('modelId')} | {backend_label(sysd)} | {sysd.get('phoneModel')}{sim}"


# --------------------------------------------------------------------------------------------- output helpers

THINK_RE = re.compile(r"<think>.*?</think>", re.S)


def strip_think(text: str) -> str:
    """Removes <think>...</think> blocks; if only a closing tag is present keeps what follows the last one."""
    text = THINK_RE.sub("", text)
    if "</think>" in text:
        text = text.rsplit("</think>", 1)[1]
    return text


def output_text(output: Any) -> str | None:
    """Final text of an llm / vlm / stt output: a bare string, or `output.text` (string)."""
    if isinstance(output, str):
        return output
    if isinstance(output, dict) and isinstance(output.get("text"), str):
        return output["text"]
    return None


def resolve_artifact(path_str: str | None, result: Result, results_roots: list[Path], subdirs: tuple[str, ...]) -> Path | None:
    """Finds a file the app wrote on the phone (absolute device path in the JSON) on the host.

    Looked up by basename in: the result file's dir and its `<subdir>/`, every results root and its `<subdir>/`
    (recursively); finally the literal path if it exists on the host.
    """
    if not path_str:
        return None
    base = os.path.basename(path_str)
    cands: list[Path] = []
    rdir = result.path.parent
    cands.append(rdir / base)
    for s in subdirs:
        cands.append(rdir / s / base)
        cands.append(rdir.parent / s / base)
    for c in cands:
        if c.is_file():
            return c
    for root in results_roots:
        root = Path(root)
        if root.is_file():
            root = root.parent
        for s in subdirs:
            hits = list(root.rglob(f"{s}/{base}")) if root.is_dir() else []
            if hits:
                return hits[0]
        hits = list(root.rglob(base)) if root.is_dir() else []
        if hits:
            return hits[0]
    p = Path(path_str)
    return p if p.is_file() else None


# --------------------------------------------------------------------------------------------- bootstrap

def bootstrap_ci(rows: list[dict], aggregate: Callable[[list[dict]], dict], resamples: int = BOOTSTRAP_RESAMPLES,
                 seed: int = BOOTSTRAP_SEED) -> dict[str, list[float | None]]:
    """Percentile bootstrap over items. Returns metric -> [lo, hi] (2.5 / 97.5 percentiles)."""
    n = len(rows)
    if n == 0:
        return {}
    rng = np.random.default_rng(seed)
    samples: dict[str, list[float]] = {}
    for _ in range(resamples):
        idx = rng.integers(0, n, size=n)
        agg = aggregate([rows[i] for i in idx])
        for k, v in agg.items():
            if isinstance(v, (int, float)) and v is not None and not (isinstance(v, float) and math.isnan(v)):
                samples.setdefault(k, []).append(float(v))
    out = {}
    for k, vals in samples.items():
        a = np.asarray(vals)
        out[k] = [float(np.percentile(a, 2.5)), float(np.percentile(a, 97.5))]
    return out


def mean(vals: Iterable[float]) -> float | None:
    vals = [v for v in vals if v is not None]
    return float(sum(vals) / len(vals)) if vals else None


def ratio(num: float, den: float) -> float | None:
    return float(num) / float(den) if den else None


# --------------------------------------------------------------------------------------------- tasks

@dataclass
class Ctx:
    dataset_root: Path = DEFAULT_DATASET_ROOT
    structured_root: Path = DEFAULT_STRUCTURED_ROOT
    results_roots: list[Path] = field(default_factory=list)
    repeats: str | None = None            # None = task default; "first" | "all"
    options: dict = field(default_factory=dict)


class Task:
    """Base class. Subclasses set the class attributes and implement load_gold / score_item / aggregate."""

    name = ""
    families: tuple[str, ...] = ()
    datasets: tuple[str, ...] = ()
    repeats = "all"                        # how repeats of one item are combined: mean over "all", or "first"
    filter_unknown = True                  # drop results whose item id is not a gold key before score_system
    metrics: dict[str, dict] = {}          # name -> {"higherIsBetter": bool, "primary": bool, "unit": str}

    def load_gold(self, ctx: Ctx, dataset: str) -> dict[str, Any]:
        raise NotImplementedError

    def subsets(self, gold_item: Any, dataset: str) -> list[str]:
        return ["all"]

    def score_item(self, result: Result, gold: Any, ctx: Ctx) -> dict:
        raise NotImplementedError

    def aggregate(self, rows: list[dict]) -> dict:
        raise NotImplementedError

    def finalize(self, rows: list[dict], gold: dict, ctx: Ctx, dataset: str) -> None:
        """Optional pass over all rows of one (system, dataset) before aggregation (detection uses it)."""

    def flags(self, entry: dict) -> list[dict]:
        return []

    def effective_gold(self, gold: dict, rows: list[dict]) -> dict:
        """Gold items a system is accountable for (classification narrows it for vendor taxonomies)."""
        return gold

    def score_system(self, results: list[Result], gold: dict, ctx: Ctx, dataset: str) -> list[dict]:
        """Default: one row per gold item that has at least one result; repeats combined per `repeats`."""
        by_item: dict[str, list[Result]] = {}
        for r in results:
            _, iid = split_input_id(r.data)
            by_item.setdefault(iid, []).append(r)
        rows = []
        policy = ctx.repeats or self.repeats
        for iid, rs in by_item.items():
            if iid not in gold:
                continue
            rs = sorted(rs, key=lambda r: (r.repeat_index, r.data.get("ts", "")))
            if policy == "first":
                rs = rs[:1]
            scored = []
            for r in rs:
                try:
                    row = self.score_item(r, gold[iid], ctx)
                except Exception as e:  # a scorer bug must not kill the whole report; counted as failure
                    row = {"failure": f"scorer-exception: {type(e).__name__}: {e}"}
                    row.update(self.failure_scores(gold[iid]))
                scored.append(row)
            rows.append(combine_repeats(iid, scored, [r.data.get("runId") for r in rs]))
        return rows

    def failure_scores(self, gold: Any) -> dict:
        """Scores assigned when an item cannot be scored at all (override per task)."""
        return {}


def combine_repeats(iid: str, scored: list[dict], run_ids: list[str]) -> dict:
    first = dict(scored[0])
    first["id"] = iid
    first["runIds"] = run_ids
    first["repeats"] = len(scored)
    if len(scored) > 1:
        numeric = [k for k, v in first.items() if isinstance(v, (int, float)) and not isinstance(v, bool)
                   and k not in ("repeats",)]
        varied = False
        for k in numeric:
            vals = [s.get(k) for s in scored if isinstance(s.get(k), (int, float))]
            if len(set(vals)) > 1:
                varied = True
            if vals:
                first[k] = float(sum(vals) / len(vals))
        fails = [s.get("failure") for s in scored if s.get("failure")]
        first["failure"] = fails[0] if len(fails) == len(scored) else None
        first["failedRepeats"] = len(fails)
        first["variesAcrossRepeats"] = varied
    return first


def build_entry(task: Task, dataset: str, subset: str, sysd: dict, rows: list[dict], n_gold: int,
                plan_ids: list[str], keep_items: bool, notes: list[str] | None = None) -> dict:
    agg = task.aggregate(rows) if rows else {}
    ci = bootstrap_ci(rows, task.aggregate) if rows else {}
    metrics = {}
    for name, meta in task.metrics.items():
        v = agg.get(name)
        metrics[name] = {"value": v, "ci95": ci.get(name), **meta}
    for name, v in agg.items():  # extra diagnostics the task returns but does not declare
        if name not in metrics:
            metrics[name] = {"value": v, "ci95": ci.get(name), "higherIsBetter": None, "primary": False}
    failed = sum(1 for r in rows if r.get("failure"))
    entry = {
        "task": task.name,
        "dataset": dataset,
        "subset": subset,
        "system": sysd,
        "systemLabel": system_label(sysd),
        "planIds": sorted(set(p for p in plan_ids if p)),
        "n": {
            "gold": n_gold,
            "scored": len(rows),
            "failed": failed,
            "missing": max(0, n_gold - len(rows)),
            "coverage": ratio(len(rows), n_gold),
            "repeatsMax": max((r.get("repeats", 1) for r in rows), default=0),
            "itemsVaryingAcrossRepeats": sum(1 for r in rows if r.get("variesAcrossRepeats")),
        },
        "primaryMetric": next((k for k, m in task.metrics.items() if m.get("primary")), None),
        "metrics": metrics,
        "flags": [],
        "notes": list(notes or []),
    }
    if entry["n"]["missing"]:
        entry["flags"].append({"id": "incomplete", "rule": "every gold item has a result", "pass": False,
                               "value": entry["n"]["coverage"], "threshold": 1.0})
    entry["flags"].extend(task.flags(entry))
    if keep_items:
        entry["items"] = [{k: v for k, v in r.items() if not k.startswith("_")} for r in rows]
    return entry


def run_task(task: Task, results: list[Result], ctx: Ctx, keep_items: bool = True) -> tuple[list[dict], dict]:
    """Scores every system found in `results` for this task. Returns (entries, skip stats)."""
    skipped = {"wrongFamily": 0, "noDataset": 0, "otherDataset": 0, "unknownItem": 0}
    groups: dict[tuple, dict] = {}
    for r in results:
        if r.family not in task.families:
            skipped["wrongFamily"] += 1
            continue
        ds, _ = split_input_id(r.data)
        if ds is None:
            skipped["noDataset"] += 1
            continue
        ds = canonical_dataset(ds)
        if ds not in task.datasets:
            skipped["otherDataset"] += 1
            continue
        sysd = r.system
        g = groups.setdefault((ds, system_key(sysd)), {"sys": sysd, "results": [], "dataset": ds})
        g["results"].append(r)
    entries = []
    gold_cache: dict[str, dict] = {}
    for (ds, _), g in sorted(groups.items(), key=lambda kv: (kv[0][0], str(kv[0][1]))):
        if ds not in gold_cache:
            gold_cache[ds] = task.load_gold(ctx, ds)
        gold = gold_cache[ds]
        known = [r for r in g["results"] if not task.filter_unknown or split_input_id(r.data)[1] in gold]
        skipped["unknownItem"] += len(g["results"]) - len(known)
        rows = task.score_system(known, gold, ctx, ds)
        task.finalize(rows, gold, ctx, ds)
        plan_ids = [r.data.get("planId") for r in g["results"]]
        subset_items: dict[str, list[str]] = {}
        for iid, gi in task.effective_gold(gold, rows).items():
            for s in task.subsets(gi, ds):
                subset_items.setdefault(s, []).append(iid)
        row_by_id = {r["id"]: r for r in rows}
        for subset, iids in sorted(subset_items.items()):
            srows = [row_by_id[i] for i in iids if i in row_by_id]
            if not srows:
                continue
            entries.append(build_entry(task, ds, subset, g["sys"], srows, len(iids), plan_ids, keep_items,
                                       notes=getattr(task, "_notes", {}).get((ds, system_key(g["sys"])))))
    return entries, skipped


DATASET_ALIASES = {"structured": "structured-output", "longform": "librispeech-longform"}


def canonical_dataset(ds: str) -> str:
    return DATASET_ALIASES.get(ds, ds)


def read_jsonl(path: Path) -> list[dict]:
    with open(path) as f:
        return [json.loads(line) for line in f if line.strip()]


def read_tsv(path: Path) -> list[dict]:
    with open(path, newline="") as f:
        header = f.readline().rstrip("\n").split("\t")
        rows = []
        for line in f:
            line = line.rstrip("\n")
            if not line:
                continue
            parts = line.split("\t")
            rows.append(dict(zip(header, parts)))
        return rows
