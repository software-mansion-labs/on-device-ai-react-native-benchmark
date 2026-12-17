"""Per-result derived metrics, latency statistics, bootstrap CI of the median, size classes, Pareto front."""
from __future__ import annotations

import math
import re
from typing import Any, Iterable

import numpy as np

from .load import Result
from .tasks import TOKEN_FAMILIES, WPS_FAMILIES

BOOTSTRAP_RESAMPLES = 1000
BOOTSTRAP_SEED = 0

TIMING_METRICS = ("e2eMs", "ttftMs", "loadColdMs", "loadWarmMs", "engineMs", "prefillMs", "decodeMs", "firstAudioMs")
DERIVED_METRICS = ("rtf", "tailLatencyMs", "wps", "prefillTokPerS", "decodeTokPerS", "tokensIn", "tokensOut")
MEMORY_METRICS = ("memLoadedMb", "memPeakMb", "memPeakRawMb", "memDisposedMb")
ALL_METRICS = TIMING_METRICS + DERIVED_METRICS + MEMORY_METRICS

THINK_RE = re.compile(r"<think>.*?</think>", re.S)


def _num(v: Any) -> float | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    return float(v)


def strip_think(text: str) -> str:
    text = THINK_RE.sub("", text)
    if "</think>" in text:
        text = text.rsplit("</think>", 1)[1]
    return text


def answer_text(data: dict) -> str | None:
    """Text the words-per-second count is taken from: llm / vlm / tools `output.text` (or a bare string),
    structured `output.raw` (the model's text; falls back to `text`). `<think>` blocks are removed."""
    out = data.get("output")
    if isinstance(out, str):
        return strip_think(out)
    if not isinstance(out, dict):
        return None
    keys = ("raw", "text") if data.get("family") == "structured" else ("text",)
    for k in keys:
        if isinstance(out.get(k), str):
            return strip_think(out[k])
    return None


def word_count(text: str) -> int:
    return len(text.split())


def token_speeds(m: dict, tokens: dict | None, family: str | None) -> dict[str, Any]:
    """Token-based speed (engine level only; tokens/s is fair there because the tokenizer is identical, plan 2).

    - prefillTokPerS = tokens.in / ttft s (harness clock, basis `ttftMs`), else tokens.in / library prefillMs
      (basis `prefillMs`); needs tokens.in >= 1 and a time >= 1 ms.
    - decodeTokPerS = (tokens.out - 1) / (e2eMs - ttftMs) s (the first token belongs to the prefill; basis
      `e2e-ttft`), else (tokens.out - 1) / library decodeMs (basis `decodeMs`); needs tokens.out >= 2, time >= 1 ms.
    - tokensIn / tokensOut = tokens.in / tokens.out as recorded.
    Only llm / vlm / structured / tools; everything is None when `tokens.source` is `estimate` (no real count)."""
    out: dict[str, Any] = {"prefillTokPerS": None, "prefillBasis": None, "decodeTokPerS": None, "decodeBasis": None,
                           "tokensIn": None, "tokensOut": None}
    tokens = tokens if isinstance(tokens, dict) else {}
    if family not in TOKEN_FAMILIES or tokens.get("source") == "estimate":
        return out
    tin, tout = _num(tokens.get("in")), _num(tokens.get("out"))
    out["tokensIn"], out["tokensOut"] = tin, tout
    ttft, e2e = m.get("ttftMs"), m.get("e2eMs")
    if tin is not None and tin >= 1:
        if ttft is not None and ttft >= 1.0:
            out["prefillTokPerS"], out["prefillBasis"] = tin / (ttft / 1000.0), "ttftMs"
        elif ttft is None and m.get("prefillMs") is not None and m["prefillMs"] >= 1.0:
            out["prefillTokPerS"], out["prefillBasis"] = tin / (m["prefillMs"] / 1000.0), "prefillMs"
    if tout is not None and tout >= 2:
        if ttft is not None and e2e is not None and e2e - ttft >= 1.0:
            out["decodeTokPerS"], out["decodeBasis"] = (tout - 1) / ((e2e - ttft) / 1000.0), "e2e-ttft"
        elif ttft is None and m.get("decodeMs") is not None and m["decodeMs"] >= 1.0:
            out["decodeTokPerS"], out["decodeBasis"] = (tout - 1) / (m["decodeMs"] / 1000.0), "decodeMs"
    return out


def derive(r: Result) -> dict[str, float | None]:
    """All metrics of one result. Timing as recorded; derived:

    - rtf (stt, stt-live, tts) = e2eMs / audio ms; audio = `input.durationMs`, else `output.audioDurationMs`
      (for tts the synthesised audio length).
    - tailLatencyMs (stt-live) = `output.tailLatencyMs` (end of the simulated microphone feed -> final text).
    - wps (llm, vlm, structured, tools) = words / generation seconds, words = whitespace tokens of the answer text,
      generation time = e2eMs - ttftMs (harness clock, same for every tool) when ttftMs is recorded, else
      library decodeMs, else e2eMs. `wpsBasis` records which one.
    - prefillTokPerS / decodeTokPerS / tokensIn / tokensOut (+ prefillBasis / decodeBasis): see token_speeds().
    - memory = loadedMb / peakMb / disposedMb minus `memory.baselineMb` of the same result. memPeakMb =
      max(peakMb, loadedMb) - baseline: the sampled peak misses the load spike in most results (`peakMb < loadedMb`,
      probe cadence), and the model is resident at least at the loaded footprint; memPeakRawMb = peakMb - baseline.
    """
    d = r.data
    t = d.get("timing") or {}
    out = d.get("output") if isinstance(d.get("output"), dict) else {}
    m: dict[str, Any] = {k: _num(t.get(k)) for k in TIMING_METRICS}
    fam = d.get("family")
    m["rtf"] = None
    if fam in ("stt", "stt-live", "tts"):
        audio = _num((d.get("input") or {}).get("durationMs")) if fam != "tts" else None
        audio = audio or _num(out.get("audioDurationMs"))
        if audio and m["e2eMs"] is not None:
            m["rtf"] = m["e2eMs"] / audio
    m["tailLatencyMs"] = _num(out.get("tailLatencyMs")) if fam == "stt-live" else None
    m["wps"], m["wpsBasis"] = None, None
    if fam in WPS_FAMILIES:
        text = answer_text(d)
        if text is not None and m["e2eMs"] is not None:
            words = word_count(text)
            if m["ttftMs"] is not None and m["e2eMs"] - m["ttftMs"] >= 1.0:
                den, basis = m["e2eMs"] - m["ttftMs"], "e2e-ttft"
            elif m["decodeMs"] is not None and m["decodeMs"] >= 1.0:
                den, basis = m["decodeMs"], "decodeMs"
            elif m["e2eMs"] >= 1.0:
                den, basis = m["e2eMs"], "e2e"
            else:
                den, basis = None, None
            if den:
                m["wps"], m["wpsBasis"] = words / (den / 1000.0), basis
    m.update(token_speeds(m, d.get("tokens"), fam))
    mem = d.get("memory") or {}
    base = _num(mem.get("baselineMb"))
    for src, dst in (("loadedMb", "memLoadedMb"), ("peakMb", "memPeakRawMb"), ("disposedMb", "memDisposedMb")):
        v = _num(mem.get(src))
        m[dst] = v - base if (v is not None and base is not None) else None
    both = [v for v in (m["memLoadedMb"], m["memPeakRawMb"]) if v is not None]
    m["memPeakMb"] = max(both) if both else None
    m["memMetric"] = mem.get("metric")
    # Android memory probe bug (RNE finding 29): every sample equals the baseline.
    m["memStale"] = bool(mem) and base is not None and _num(mem.get("loadedMb")) == base and _num(mem.get("peakMb")) == base
    return m


# ------------------------------------------------------------------------------------------------- statistics

def bootstrap_median_ci(values_by_item: dict[str, list[float]], resamples: int = BOOTSTRAP_RESAMPLES,
                        seed: int = BOOTSTRAP_SEED) -> list[float] | None:
    """95 % percentile bootstrap CI of the median.

    With >= 2 items the resampling unit is the item (cluster bootstrap: repeats of one input are correlated);
    with one item the individual runs are resampled. Fewer than 2 values -> None."""
    items = [np.asarray(v, dtype=float) for v in values_by_item.values() if v]
    n_vals = sum(len(v) for v in items)
    if n_vals < 2:
        return None
    rng = np.random.default_rng(seed)
    if len(items) >= 2:
        k = len(items)
        meds = np.empty(resamples)
        for i in range(resamples):
            idx = rng.integers(0, k, size=k)
            meds[i] = np.median(np.concatenate([items[j] for j in idx]))
    else:
        vals = items[0]
        idx = rng.integers(0, len(vals), size=(resamples, len(vals)))
        meds = np.median(vals[idx], axis=1)
    return [float(np.percentile(meds, 2.5)), float(np.percentile(meds, 97.5))]


def describe(values_by_item: dict[str, list[float]]) -> dict:
    vals = np.asarray([v for vs in values_by_item.values() for v in vs], dtype=float)
    if vals.size == 0:
        return {"n": 0, "median": None, "p90": None, "iqr": None, "ci95": None}
    q25, q50, q75, q90 = np.percentile(vals, [25, 50, 75, 90])
    return {"n": int(vals.size), "median": float(q50), "p90": float(q90), "iqr": float(q75 - q25),
            "ci95": bootstrap_median_ci(values_by_item)}


def sustained(results: Iterable[Result], derived: dict[int, dict]) -> dict:
    """Plan 1: speed of run 10 / run 1 = e2e(run 1) / e2e(run 10), per input with >= 10 timed repeats in
    repeat.index order (ts as tie break); median over inputs. Whether the runs were back to back with no
    cooldown is a property of the run plan, not checked here."""
    by_item: dict[str, list[tuple]] = {}
    for r in results:
        e2e = derived[id(r)]["e2eMs"]
        if r.error or e2e is None or e2e <= 0:
            continue
        by_item.setdefault(r.item, []).append((r.repeat_index, r.data.get("ts", ""), e2e))
    ratios = []
    for rows in by_item.values():
        rows.sort()
        if len(rows) >= 10:
            ratios.append(rows[0][2] / rows[9][2])
    return {"value": float(np.median(ratios)) if ratios else None, "inputs": len(ratios)}


# ------------------------------------------------------------------------------------------------- size class

def size_class(model_id: str | None, result_model: dict, backend_kind: str | None, manifest: dict) -> tuple[str, str]:
    """Plan 3 size class -> (class, basis). S <= 1B params (or <= 700 MB), M <= 2.5B (<= 1.8 GB),
    L <= 4B (<= 3 GB), System = OS models; above L -> `>L` (outside the plan's classes); else `unknown`."""
    man = manifest.get(model_id or "", {})
    lic = str(man.get("licence", ""))
    if (model_id or "").endswith("-system") or backend_kind == "system" or "system model" in lic:
        return "System", "OS model"
    params = _num(man.get("params"))
    if params is not None:
        cls = "S" if params <= 1 else "M" if params <= 2.5 else "L" if params <= 4 else ">L"
        return cls, f"{params:g}B params (manifest)"
    nbytes = sum((f.get("bytes") or 0) for f in man.get("files", [])) if man else (result_model or {}).get("bytes") or 0
    if nbytes:
        mb = nbytes / 1e6
        cls = "S" if mb <= 700 else "M" if mb <= 1800 else "L" if mb <= 3000 else ">L"
        return cls, f"{mb:.0f} MB on disk"
    return "unknown", "no params, no file size" + ("" if man else ", not in manifest")


# ------------------------------------------------------------------------------------------------- pareto

def pareto_front(points: list[tuple[float, float]]) -> list[int]:
    """Indices of non-dominated points; x lower = better, y higher = better (orient y before calling).
    A point is dominated when another has x <= and y >= with at least one strict. Returned sorted by x."""
    idx = []
    for i, (x, y) in enumerate(points):
        dominated = any((x2 <= x and y2 >= y) and (x2 < x or y2 > y) for j, (x2, y2) in enumerate(points) if j != i)
        if not dominated:
            idx.append(i)
    return sorted(idx, key=lambda i: (points[i][0], -points[i][1]))
