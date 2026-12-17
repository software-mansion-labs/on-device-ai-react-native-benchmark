"""Latency groups (system x family x dataset), their statistics, and the join with scores.json entries."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .load import Result, dataset_of, phone_key, system_key, system_label
from .stats import ALL_METRICS, derive, describe, size_class, sustained
from .tasks import task_conf, task_for


@dataclass
class Group:
    sys: dict
    dataset: str
    results: list[Result] = field(default_factory=list)
    stats: dict[str, dict] = field(default_factory=dict)
    attempts: int = 0
    failed: int = 0
    errors: int = 0
    sustained: dict = field(default_factory=dict)
    wps_basis: list[str] = field(default_factory=list)
    prefill_basis: list[str] = field(default_factory=list)
    decode_basis: list[str] = field(default_factory=list)
    mem_metric: str | None = None
    mem_stale: bool = False
    size_class: str = "unknown"
    size_basis: str = ""
    licence: str | None = None
    items: int = 0

    @property
    def key(self) -> tuple:
        return (system_key(self.sys), self.dataset)

    @property
    def task(self) -> str:
        return task_for(self.sys.get("family"), self.dataset)

    @property
    def phone(self) -> tuple:
        return phone_key(self.sys)

    @property
    def label(self) -> str:
        return system_label(self.sys)

    @property
    def failure_rate(self) -> float | None:
        return self.failed / self.attempts if self.attempts else None


def build_groups(results: list[Result], manifest: dict) -> list[Group]:
    groups: dict[tuple, Group] = {}
    for r in results:
        sysd = r.system
        ds = dataset_of(r.data)
        g = groups.setdefault((system_key(sysd), ds), Group(sys=sysd, dataset=ds))
        g.results.append(r)
    for g in groups.values():
        finalize(g, manifest)
    return sorted(groups.values(), key=lambda g: (g.phone, g.task, str(g.sys.get("tool")), g.label))


def finalize(g: Group, manifest: dict) -> None:
    derived = {id(r): derive(r) for r in g.results}
    g.attempts = len(g.results)
    g.failed = sum(1 for r in g.results if r.failed)
    g.errors = sum(1 for r in g.results if r.error)
    g.items = len({r.item for r in g.results})
    ok = [r for r in g.results if not r.error]  # latency only from runs that returned (sanity fail still timed)
    for metric in ALL_METRICS:
        by_item: dict[str, list[float]] = {}
        for r in ok:
            v = derived[id(r)].get(metric)
            if v is not None:
                by_item.setdefault(r.item, []).append(v)
        g.stats[metric] = describe(by_item)
    g.sustained = sustained(g.results, derived)
    g.wps_basis = sorted({derived[id(r)]["wpsBasis"] for r in ok if derived[id(r)].get("wpsBasis")})
    g.prefill_basis = sorted({derived[id(r)]["prefillBasis"] for r in ok if derived[id(r)].get("prefillBasis")})
    g.decode_basis = sorted({derived[id(r)]["decodeBasis"] for r in ok if derived[id(r)].get("decodeBasis")})
    metrics = {derived[id(r)]["memMetric"] for r in ok if derived[id(r)].get("memMetric")}
    g.mem_metric = "/".join(sorted(metrics)) or None
    g.mem_stale = any(derived[id(r)]["memStale"] for r in ok)
    first_model = (g.results[0].data.get("model") or {}) if g.results else {}
    g.size_class, g.size_basis = size_class(g.sys.get("modelId"), first_model, g.sys.get("backend"), manifest)
    g.licence = (manifest.get(g.sys.get("modelId") or "") or {}).get("licence")


# ------------------------------------------------------------------------------------------------- quality join

def index_scores(scores: dict | None) -> dict[tuple, list[dict]]:
    """(system key, dataset) -> scores entries (every task / subset of that system on that dataset)."""
    idx: dict[tuple, list[dict]] = {}
    for e in (scores or {}).get("entries", []):
        idx.setdefault((system_key(e.get("system") or {}), e.get("dataset")), []).append(e)
    return idx


def failing_flags(scores: dict | None) -> dict[tuple, list[dict]]:
    """(system key, scorer task) -> failing flags across every dataset / subset of that task, so a system that
    fails `stt-usable` on test-clean is marked in its test-other and FLEURS charts too."""
    out: dict[tuple, list[dict]] = {}
    for e in (scores or {}).get("entries", []):
        for f in e.get("flags", []):
            if f.get("pass") is False:
                lst = out.setdefault((system_key(e.get("system") or {}), e.get("task")), [])
                if f.get("id") not in {x.get("id") for x in lst}:
                    lst.append({**f, "dataset": e.get("dataset"), "subset": e.get("subset")})
    return out


@dataclass
class Point:
    group: Group
    task: str
    subset: str | None
    quality: dict | None           # {"metric", "value", "ci95", "higherIsBetter", "unit"} or None
    entry: dict | None
    flags: list[dict]

    @property
    def flag_ids(self) -> list[str]:
        return [f.get("id") for f in self.flags]


def chart_units(groups: list[Group], scores: dict | None) -> dict[tuple, list[Point]]:
    """(phone, task, subset) -> points. A scored task gets one unit per configured subset; groups with no entry
    for that subset are kept with quality None (latency-only strip). Latency-only tasks get subset None."""
    sidx = index_scores(scores)
    fl = failing_flags(scores)
    units: dict[tuple, list[Point]] = {}
    for g in groups:
        conf = task_conf(g.task)
        scorer = conf.get("scorer")
        if not scorer or not conf.get("subsets"):
            units.setdefault((g.phone, g.task, None), []).append(Point(g, g.task, None, None, None, []))
            continue
        entries = [e for e in sidx.get(g.key, []) if e.get("task") == scorer]
        flags = fl.get((system_key(g.sys), scorer), [])
        for subset in conf["subsets"]:
            e = next((x for x in entries if x.get("subset") == subset), None)
            q = None
            if e is not None:
                pm = e.get("primaryMetric")
                m = (e.get("metrics") or {}).get(pm) or {}
                if m.get("value") is not None:
                    q = {"metric": pm, "value": m["value"], "ci95": m.get("ci95"),
                         "higherIsBetter": m.get("higherIsBetter", True), "unit": m.get("unit")}
            units.setdefault((g.phone, g.task, subset), []).append(Point(g, g.task, subset, q, e, flags))
    return units


def unmatched_entries(groups: list[Group], scores: dict | None) -> list[dict]:
    """Scores entries whose system x dataset has no latency group (e.g. scores.json from another run dir)."""
    keys = {g.key for g in groups}
    return [e for e in (scores or {}).get("entries", [])
            if (system_key(e.get("system") or {}), e.get("dataset")) not in keys]


def fmt(v: Any) -> str:
    """Compact number for tables: >= 100 no decimals, >= 10 one, >= 1 two, else three significant."""
    if v is None:
        return "–"
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, int):
        return str(v)
    a = abs(v)
    if a >= 100:
        return f"{v:.0f}"
    if a >= 10:
        return f"{v:.1f}"
    if a >= 1:
        return f"{v:.2f}"
    return f"{v:.3g}"


def fmt_quality(v: Any, unit: str | None) -> str:
    if v is None:
        return "–"
    return f"{100 * v:.1f} %" if unit == "fraction" else fmt(v)
