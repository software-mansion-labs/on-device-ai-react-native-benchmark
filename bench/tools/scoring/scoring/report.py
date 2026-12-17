"""Report assembly: cross-system quality bars, JSON report, stdout table."""
from __future__ import annotations

import datetime as _dt
import json
import sys
from pathlib import Path

from .common import BOOTSTRAP_RESAMPLES, BOOTSTRAP_SEED, REPORT_SCHEMA, SCORER_VERSION

REFERENCES = {
    "ifeval": "google-research/google-research@e6890f85757dd84e27ca6df2dd30651dafad28e0 instruction_following_eval (vendored, Apache-2.0)",
    "bfcl": "ShishirPatil/gorilla@c15b2a151662cac9839c96d7dfb1493b5329c975 bfcl_eval/eval_checker/ast_eval/ast_checker.py (vendored, Apache-2.0)",
    "whisperNormalizer": "openai/whisper v20250625 (31243bad) whisper/normalizers EnglishTextNormalizer (vendored, MIT)",
    "textvqa": "facebookresearch/mmf@72f898ec35af86567423c7a019dd1dc5175d1a5a mmf/utils/m4c_evaluators.py (vendored, BSD)",
    "coco": "pycocotools 2.0.11",
    "retrieval": "pytrec-eval-terrier 0.5.11 (trec_eval ndcg_cut.10, recall.10)",
    "wer/cer": "jiwer 4.0.0",
    "jsonschema": "jsonschema 4.26.0, Draft 2020-12",
    "ttsAsr": "faster-whisper 1.2.1 + Systran/faster-whisper-large-v3",
    "ttsMos": "sarulab-speech/UTMOSv2@cc2700db57bb83ee13dc31ebe1b868c254e15d09 (MIT)",
}

ENGINE_TASKS = ("gsm8k", "ifeval")
ENGINE_GAP = 0.03


def cross_system_flags(entries: list[dict]) -> None:
    """Plan 6, engine level: a runtime must stay within 3 pp of the best runtime for the same model on GSM8K /
    IFEval (same phone). Same model = same `model.name` in the result (e.g. "Qwen3 1.7B" across .pte / .gguf)."""
    groups: dict[tuple, list[dict]] = {}
    for e in entries:
        if e["task"] not in ENGINE_TASKS:
            continue
        s = e["system"]
        k = (e["task"], e["dataset"], e["subset"], s.get("modelName"), s.get("platform"), s.get("phoneModel"),
             s.get("isSimulator"))
        groups.setdefault(k, []).append(e)
    for k, es in groups.items():
        vals = [(e, e["metrics"][e["primaryMetric"]]["value"]) for e in es]
        vals = [(e, v) for e, v in vals if v is not None]
        if len(vals) < 2:
            continue
        best = max(v for _, v in vals)
        for e, v in vals:
            e["flags"].append({"id": "engine-quality", "threshold": ENGINE_GAP, "value": best - v, "best": best,
                               "rule": "within 3 percentage points of the best runtime for the same model and phone (plan 6)",
                               "pass": best - v <= ENGINE_GAP + 1e-12, "comparedSystems": len(vals)})


def _portable(path: str) -> str:
    """Local checkout and home directory replaced, so a scores.json kept in git names no user."""
    repo = str(Path(__file__).resolve().parents[4])
    return str(path).replace(repo, "/path/to/on-device-ai-comparison").replace(str(Path.home()), "/Users/user")


def build_report(entries: list[dict], argv: list[str], roots: list[str], dataset_root: str, load_stats: dict,
                 skipped: dict) -> dict:
    return {
        "schema": REPORT_SCHEMA,
        "scorerVersion": SCORER_VERSION,
        "generatedAt": _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds"),
        "command": argv,
        "resultsRoots": roots,
        "datasetRoot": _portable(dataset_root),
        "bootstrap": {"resamples": BOOTSTRAP_RESAMPLES, "seed": BOOTSTRAP_SEED, "method": "percentile", "ci": 0.95,
                      "unit": "item"},
        "references": REFERENCES,
        "loadStats": load_stats,
        "skipped": skipped,
        "entries": entries,
    }


def _fmt(v, unit=None):
    if v is None:
        return "-"
    if unit == "fraction":
        return f"{100 * v:.1f}%"
    return f"{v:.3f}"


def print_table(entries: list[dict], out=sys.stdout) -> None:
    rows = [("task", "dataset/subset", "system", "primary", "value [95% CI]", "n", "flags")]
    for e in entries:
        pm = e["primaryMetric"]
        m = e["metrics"].get(pm, {})
        ci = m.get("ci95")
        u = m.get("unit")
        val = _fmt(m.get("value"), u) + (f" [{_fmt(ci[0], u)}, {_fmt(ci[1], u)}]" if ci else "")
        n = f"{e['n']['scored']}/{e['n']['gold']}" + (f" ({e['n']['failed']} fail)" if e["n"]["failed"] else "")
        fl = ",".join(f"{f['id']}:{'ok' if f['pass'] else 'BELOW'}" for f in e["flags"]) or "-"
        rows.append((e["task"], f"{e['dataset']}/{e['subset']}", e["systemLabel"], pm or "-", val, n, fl))
    widths = [min(max(len(str(r[i])) for r in rows), 70) for i in range(len(rows[0]))]
    for r in rows:
        print("  ".join(str(c)[:70].ljust(w) for c, w in zip(r, widths)), file=out)


def write_report(report: dict, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=1, ensure_ascii=False, default=_default) + "\n")


def _default(o):
    try:
        import numpy as np
        if isinstance(o, np.generic):
            return o.item()
        if isinstance(o, np.ndarray):
            return o.tolist()
    except ImportError:  # pragma: no cover
        pass
    if isinstance(o, set):
        return sorted(o)
    if isinstance(o, Path):
        return str(o)
    raise TypeError(f"not JSON serialisable: {type(o)}")
