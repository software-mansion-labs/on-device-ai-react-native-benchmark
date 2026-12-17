"""Loading of result JSONs, scores.json, the model manifest, driver logs and thermal files.

The system key is the C5 scorer's (`bench/tools/scoring/scoring/common.py` SYSTEM_FIELDS ... system_label: the
requested-backend resolution, backend_defaults, system_of), copied verbatim so quality entries join latency groups by
the same fields; tests/test_report.py checks that the two copies stay identical.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable

REPORT_DIR = Path(__file__).resolve().parents[1]           # bench/tools/report
BENCH_DIR = REPORT_DIR.parents[1]                          # bench
DEFAULT_MANIFEST = BENCH_DIR / "data" / "models" / "manifest.json"
DEFAULT_DEV_LEVEL_DIR = BENCH_DIR / "data" / "developer-level"
DEFAULT_SMOKE_CATALOG = BENCH_DIR / "tools" / "driver" / "smoke-catalog.json"

SYSTEM_FIELDS = ("adapterId", "tool", "toolVersion", "variant", "family", "modelId", "modelName", "quant",
                 "backend", "backendRequested", "platform", "phoneModel", "isSimulator")

DATASET_ALIASES = {"structured": "structured-output", "longform": "librispeech-longform"}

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



def display_label(sysd: dict, with_phone: bool = False) -> str:
    """Short label for charts and tables: tool, version, model, backend (backend_label: the requested backend, plus
    the engine kind when it differs) and the variant when not main."""
    b = backend_label(sysd)
    if len(b) > 24:
        b = b[:23] + "…"
    lab = f"{sysd.get('tool')} {sysd.get('toolVersion') or ''} · {sysd.get('modelId')} · {b}"
    if sysd.get("variant") not in (None, "main"):
        lab += f" [{sysd.get('variant')}]"
    if with_phone:
        lab += f" · {sysd.get('phoneModel')}{' sim' if sysd.get('isSimulator') else ''}"
    return lab


def phone_key(sysd: dict) -> tuple:
    return (sysd.get("platform"), sysd.get("phoneModel"), bool(sysd.get("isSimulator")))


def phone_label(pk: tuple) -> str:
    platform, model, sim = pk
    return f"{model} ({platform}{', simulator/emulator' if sim else ''})"


def phone_slug(pk: tuple) -> str:
    platform, model, sim = pk
    s = f"{platform}-{model}{'-sim' if sim else ''}".lower()
    return "".join(c if c.isalnum() else "-" for c in s).strip("-")


def split_input_id(data: dict) -> tuple[str | None, str]:
    """(datasetKey, itemId), same convention as the scorer (`input.dataset` wins, else `<key>:` prefix)."""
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


def dataset_of(data: dict) -> str:
    """Grouping dataset: canonical dataset key, else `smoke` for smoke inputs, else `(no dataset)`."""
    ds, iid = split_input_id(data)
    if ds:
        return DATASET_ALIASES.get(ds, ds)
    if iid.startswith("smoke-"):
        return "smoke"
    return "(no dataset)"


@dataclass
class Result:
    data: dict
    path: Path
    sysd: dict | None = None      # system_of() with the run's backend defaults, set by load_results

    @property
    def system(self) -> dict:
        return self.sysd if self.sysd is not None else system_of(self.data)

    @property
    def warmup(self) -> bool:
        return bool((self.data.get("repeat") or {}).get("warmup", False))

    @property
    def repeat_index(self) -> int:
        return int((self.data.get("repeat") or {}).get("index", 0) or 0)

    @property
    def error(self) -> dict | None:
        return self.data.get("error")

    @property
    def failed(self) -> bool:
        return bool(self.error) or self.data.get("sanity") == "fail"

    @property
    def item(self) -> str:
        return split_input_id(self.data)[1]


def is_result(d: Any) -> bool:
    return isinstance(d, dict) and "family" in d and "adapterId" in d and isinstance(d.get("input"), dict)


def load_results(roots: Iterable[Path], warmups: list | None = None) -> tuple[list[Result], dict]:
    """All result JSONs under the roots (recursive). Warm-ups and non-results are counted and skipped; when a
    `warmups` list is given the warm-up results are appended to it (deviations.md lists their errors)."""
    out: list[Result] = []
    stats = {"files": 0, "notResult": 0, "unreadable": 0, "warmupSkipped": 0, "results": 0}
    seen = set()
    loaded: list[Result] = []     # warm-ups included: they tell which backend an errored result's step ran on
    for root in roots:
        root = Path(root)
        files = sorted(root.rglob("*.json")) if root.is_dir() else [root]
        for p in files:
            rp = p.resolve()
            if rp in seen or (root.is_dir() and p.relative_to(root).parts[0] == "report"):
                continue  # our own default output dir <runs>/report/ is never input
            seen.add(rp)
            stats["files"] += 1
            try:
                d = json.loads(p.read_text())
            except Exception:
                stats["unreadable"] += 1
                continue
            if not is_result(d):
                stats["notResult"] += 1
                continue
            r = Result(d, p)
            loaded.append(r)
            if r.warmup:
                stats["warmupSkipped"] += 1
                if warmups is not None:
                    warmups.append(r)
                continue
            out.append(r)
    defaults = backend_defaults(r.data for r in loaded)
    for r in loaded:
        r.sysd = system_of(r.data, defaults)
    stats["results"] = len(out)
    return out, stats


def load_scores(path: Path | None) -> dict | None:
    if not path or not Path(path).is_file():
        return None
    d = json.loads(Path(path).read_text())
    if not str(d.get("schema", "")).startswith("bench-scores/"):
        raise ValueError(f"{path}: not a bench-scores report (schema={d.get('schema')!r})")
    return d


def load_manifest(path: Path | None) -> dict:
    if not path or not Path(path).is_file():
        return {}
    return (json.loads(Path(path).read_text()) or {}).get("models", {})


def load_jsonl(path: Path) -> list[dict]:
    out = []
    for line in Path(path).read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:
            out.append({"event": "unparseable-line", "raw": line[:200]})
    return out


def load_driver_logs(roots: Iterable[Path]) -> dict[Path, list[dict]]:
    logs = {}
    for root in roots:
        root = Path(root)
        if root.is_dir():
            for p in sorted(root.rglob("driver-log-*.jsonl")):
                logs[p] = load_jsonl(p)
    return logs


def load_thermal_files(roots: Iterable[Path]) -> dict[Path, dict]:
    out = {}
    for root in roots:
        root = Path(root)
        if root.is_dir():
            for p in sorted(root.rglob("thermal.json")):
                try:
                    out[p] = json.loads(p.read_text())
                except Exception:
                    out[p] = {"unreadable": True}
    return out


def load_memory_baselines(roots: Iterable[Path]) -> list[dict]:
    out = []
    for root in roots:
        root = Path(root)
        if root.is_dir():
            for p in sorted(root.rglob("memory-baseline-*.json")):
                try:
                    out.append(json.loads(p.read_text()))
                except Exception:
                    pass
    return out
