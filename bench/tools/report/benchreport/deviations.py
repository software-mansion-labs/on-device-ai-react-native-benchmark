"""Deviation list (plan 7 step 8): failed results (warm-ups included), driver events, thermal gate waits, steps not
run, catalog coverage (smoke), quality bars not met, measurement gaps (data checks per system)."""
from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Iterable

from .groups import Group, failing_flags, fmt
from .load import BENCH_DIR, Result, backend_label, requested_backend

DRIVER_EVENTS = ("adapter-crash", "disconnected", "reconnected", "driver-error", "gate-timeout", "background", "locked",
                 "stalled")
BAD_STATUS = ("app-died", "stalled", "timeout", "disconnected")
REPO_DIR = BENCH_DIR.parent
TEXT_FAMILIES = ("llm", "vlm", "structured", "tools")   # results that carry output.finishReason
TTFT_FAMILIES = ("llm", "vlm")
MAX_ROWS = 50


def _short(s: str | None, n: int = 160) -> str:
    s = " ".join(str(s or "").split()).replace("|", "/")
    return s if len(s) <= n else s[: n - 1] + "…"


def _phone(data: dict) -> str:
    ph = data.get("phone") or {}
    return f"{ph.get('model')}{' (sim)' if ph.get('isSimulator') else ''}"


def sys_of(r: Result) -> tuple:
    """(phone, adapter, model, requested backend): the system as planned (plan steps carry the requested backend, None
    = adapter default), stable across errored and good results."""
    return (_phone(r.data), r.data.get("adapterId"), (r.data.get("model") or {}).get("id"), requested_backend(r.data))


def backend_names(results: Iterable[Result]) -> dict[tuple, str]:
    """(adapter, model, requested backend) -> backend_label of those results, so a plan step / gap row names its
    backend the way the tables do (`xnnpack` for an RNE default step, `gpu (metal)`)."""
    out: dict[tuple, str] = {}
    for r in results:
        k = (r.data.get("adapterId"), (r.data.get("model") or {}).get("id"), requested_backend(r.data))
        lab = backend_label(r.system)
        if k not in out or out[k] in ("unknown", "None"):
            out[k] = lab
    return out


def sys_label(k: tuple, names: dict[tuple, str] | None = None) -> str:
    b = (names or {}).get((k[1], k[2], k[3])) or k[3] or "default"
    return f"{k[0]} · {k[1]} · {k[2]} · {b}"


def failed_results(results: list[Result], warmups: Iterable[Result] = ()) -> list[dict]:
    """Every result with `error` or sanity fail (warm-ups included), grouped by adapter + model + backend + phone."""
    by: dict[tuple, dict] = {}
    for r in list(results) + list(warmups):
        s = r.system
        k = (s["adapterId"], s["modelId"], s["phoneModel"], bool(s["isSimulator"]), backend_label(s))
        g = by.setdefault(k, {"adapterId": k[0], "modelId": k[1], "phone": f"{k[2]}" + (" (sim)" if k[3] else ""),
                              "backend": k[4],
                              "attempts": 0, "failed": 0, "errors": 0, "warmupFailed": 0, "first": None,
                              "firstTs": None, "lastTs": None, "lastFailed": None, "phases": set()})
        g["attempts"] += 1
        ts = r.data.get("ts", "")
        if g["lastTs"] is None or ts >= g["lastTs"]:
            g["lastTs"], g["lastFailed"] = ts, r.failed
        if not r.failed:
            continue
        g["failed"] += 1
        g["warmupFailed"] += r.warmup
        if r.error:
            g["errors"] += 1
            g["phases"].add(r.error.get("phase") or "?")
        msg = (r.error or {}).get("message") or r.data.get("sanityNote") or "sanity fail (no note)"
        if g["firstTs"] is None or ts < g["firstTs"]:
            g["first"], g["firstTs"] = msg, ts
    return sorted([g for g in by.values() if g["failed"]], key=lambda g: (g["phone"], g["adapterId"], str(g["modelId"]), g["backend"]))


def driver_findings(logs: dict[Path, list[dict]]) -> dict:
    events, plans, gates, sessions, thermal = [], [], [], [], []
    for path, evs in logs.items():
        sess = None
        for e in evs:
            ev = e.get("event")
            if ev == "session":
                argv = e.get("argv") if isinstance(e.get("argv"), list) else []
                sess = {"log": path.name, "target": e.get("target"), "command": e.get("command"),
                        "scheduled": sum(n for _, n in (e.get("schedule") or [])), "skipped": e.get("skipped") or {},
                        "results": 0, "crashes": 0, "plans": 0, "finished": False,
                        # `run <target> <variant> <plan.json> ...`: the plan file, to list the steps that did not run
                        "planArg": argv[3] if e.get("command") == "run" and len(argv) >= 4 else None}
                sessions.append(sess)
            elif ev == "plan-finished":
                plans.append({"log": path.name, "planArg": sess.get("planArg") if sess else None,
                              **{k: e.get(k) for k in ("target", "variant", "planId", "status", "results", "pass",
                                                       "expected", "schemaInvalid")}})
                if sess:
                    sess["results"] += e.get("results") or 0
                    sess["plans"] += 1
                if e.get("appThermal"):
                    thermal.append({"source": f"{path.name} {e.get('planId')}", "planId": e.get("planId"),
                                    "thermal": e["appThermal"]})
            elif ev == "smoke-all-finished" and sess:
                sess["finished"] = True
            elif ev in ("gate", "gate-wait", "gate-timeout"):
                gates.append({**e, "log": path.name})
            if ev in DRIVER_EVENTS:
                events.append({**e, "log": path.name, "detailLog": e.get("log")})
                if ev == "adapter-crash" and sess:
                    sess["crashes"] += 1
    # thermal gate: per label the longest wait (the final gate event carries the total)
    waits: dict[tuple, dict] = {}
    for g in gates:
        k = (g["log"], g.get("label"))
        w = waits.setdefault(k, {"log": g["log"], "target": g.get("target"), "label": g.get("label"), "waitedS": 0.0,
                                 "polls": 0, "timeout": False, "maxBatteryC": None, "maxStatus": None,
                                 "iosState": None})
        w["waitedS"] = max(w["waitedS"], float(g.get("waitedS") or g.get("sleepS") or 0))
        if g.get("event") == "gate-wait":
            w["polls"] += 1
        if g.get("event") == "gate-timeout":
            w["timeout"] = True
        rd = g.get("readings") or {}
        if rd.get("batteryC") is not None:
            w["maxBatteryC"] = max(w["maxBatteryC"] or 0, rd["batteryC"])
        if rd.get("thermalStatus") is not None:
            w["maxStatus"] = max(w["maxStatus"] or 0, rd["thermalStatus"])
        if g.get("lastAppThermalState"):
            w["iosState"] = g["lastAppThermalState"]
    unfinished = [x for x in sessions if x["command"] == "run" and not x["plans"]]
    return {"events": events, "plans": plans, "sessions": sessions, "thermal": thermal, "unfinishedRuns": unfinished,
            "gateWaits": [w for w in waits.values() if w["polls"] or w["waitedS"] >= 1 or w["timeout"]],
            "gates": len(waits)}


def resolve_plan(arg: str | None, roots: Iterable[Path] = ()) -> dict | None:
    """The run plan a driver session ran (path as given on the driver command line: absolute, or relative to the repo
    root the driver runs from, or to a runs dir)."""
    if not arg:
        return None
    p = Path(arg)
    cands = [p] if p.is_absolute() else [REPO_DIR / p, Path.cwd() / p] + [Path(r) / p for r in roots]
    for c in cands:
        if c.is_file():
            try:
                d = json.loads(c.read_text())
            except Exception:
                return None
            return d if isinstance(d, dict) and isinstance(d.get("steps"), list) else None
    return None


def steps_not_run(plans: list[dict], all_results: list[Result], roots: Iterable[Path] = ()) -> tuple[list[dict], list[dict]]:
    """Per finished plan (driver `plan-finished`) whose plan file resolves: every (adapter, model, backend, input) with
    fewer result files (warm-ups included) than warmups + repeats. Returns (rows, plans whose file did not resolve)."""
    have = Counter((r.data.get("planId"), r.data.get("adapterId"), (r.data.get("model") or {}).get("id"),
                    requested_backend(r.data), (r.data.get("input") or {}).get("id")) for r in all_results)
    rows, unresolved, seen = [], [], set()
    for p in plans:
        if p.get("planId") in seen:
            continue
        seen.add(p.get("planId"))
        plan = resolve_plan(p.get("planArg"), roots)
        if plan is None:
            if p.get("planArg"):
                unresolved.append(p)
            continue
        st = plan.get("settings") or {}
        per = int(st.get("warmups") or 0) + int(st.get("repeats") or 1) if plan.get("mode") == "measure" else 1
        for step in plan["steps"]:
            for inp in step.get("inputs") or []:
                n = have[(p.get("planId"), step.get("adapterId"), step.get("modelId"), step.get("backend"), inp.get("id"))]
                if n < per:
                    rows.append({"target": p.get("target"), "planId": p.get("planId"), "adapterId": step.get("adapterId"),
                                 "modelId": step.get("modelId"), "backend": step.get("backend"), "input": inp.get("id"),
                                 "got": n, "expected": per})
    return rows, unresolved


def _null_finish(d: dict) -> bool:
    out = d.get("output")
    fr = d.get("finishReason")
    if fr is None and isinstance(out, dict):
        fr = out.get("finishReason")
    return fr is None


def measurement_gaps(results: list[Result], warmups: list[Result], thermal_by_plan: dict[str, dict],
                     planned: list[tuple]) -> list[tuple]:
    """Concrete data gaps as (gap, system/plan, count, detail) rows. `planned`: (phone/target, adapter, model, backend)
    of resolved plan steps, so a system without any result file still shows up."""
    rows: list[tuple] = []
    allr = list(results) + list(warmups)
    names = backend_names(allr)
    per: dict[tuple, Counter] = {}
    for r in allr:
        c = per.setdefault(sys_of(r), Counter())
        c["all"] += 1
        c["warmup"] += r.warmup
        c["error"] += bool(r.error)
        c["measured"] += (not r.warmup and not r.error)
    for k in sorted(per, key=lambda k: tuple(map(str, k))):
        c = per[k]
        if c["measured"] == 0:
            rows.append(("no measured repeat", sys_label(k, names), f"0 of {c['all']}",
                         f"{c['warmup']} warm-up(s), {c['error']} with error"))
    seen_targets = {(k[1], k[2], k[3]) for k in per}
    for k in sorted(set(planned), key=lambda k: tuple(map(str, k))):
        if (k[1], k[2], k[3]) not in seen_targets:
            rows.append(("no measured repeat", sys_label(k, names), "0 of 0", "planned, no result file at all"))
    for pid, t in sorted(thermal_by_plan.items(), key=lambda kv: str(kv[0])):
        if isinstance(t, dict) and "end" not in t:
            rows.append(("thermal.json without `end`", str(pid), "–", "plan did not finish (start state "
                         f"{(t.get('start') or {}).get('state') if isinstance(t.get('start'), dict) else t.get('start')})"))

    def per_system(name: str, pick, bad, detail: str, scope: str):
        tot: dict[tuple, list[int]] = {}
        for r in allr:
            if pick(r):
                v = tot.setdefault(sys_of(r), [0, 0])
                v[0] += 1
                v[1] += bool(bad(r))
        for k in sorted(tot, key=lambda k: tuple(map(str, k))):
            if tot[k][1]:
                rows.append((name, sys_label(k, names), f"{tot[k][1]} of {tot[k][0]} {scope}", detail))

    ok = lambda r: not r.error  # noqa: E731
    per_system("`finishReason` null", lambda r: ok(r) and r.data.get("family") in TEXT_FAMILIES, lambda r: _null_finish(r.data),
               "`output.finishReason` missing or null", "results without error (incl. warm-ups)")
    per_system("`ttftMs` null", lambda r: ok(r) and r.data.get("family") in TTFT_FAMILIES,
               lambda r: (r.data.get("timing") or {}).get("ttftMs") is None, "`timing.ttftMs` missing or null",
               "results without error (incl. warm-ups)")
    mem = lambda r: isinstance(r.data.get("memory"), dict) and bool(r.data.get("memory"))  # noqa: E731
    per_system("`memory.disposedMb` missing", mem, lambda r: r.data["memory"].get("disposedMb") is None,
               "memory block without `disposedMb`", "results with a memory block")

    def peak_lt(r):
        m = r.data["memory"]
        return isinstance(m.get("peakMb"), (int, float)) and isinstance(m.get("loadedMb"), (int, float)) \
            and m["peakMb"] < m["loadedMb"]
    per_system("`peakMb` < `loadedMb`", lambda r: mem(r) and not r.warmup, peak_lt,
               "peak sampled below the loaded footprint (probe cadence); the tables use max(peak, loaded)",
               "measured results with a memory block (warm-ups excluded)")
    return rows


def catalog_coverage(catalog: dict | None, results: list[Result]) -> list[dict]:
    """Smoke mode: catalog entries (platform x adapter) of the platforms present with no result in the dir, or
    whose newest result fails."""
    if not catalog:
        return []
    platforms = {(r.data.get("phone") or {}).get("platform") for r in results}
    newest: dict[tuple, Result] = {}
    for r in results:
        k = ((r.data.get("phone") or {}).get("platform"), r.data.get("adapterId"))
        if k not in newest or r.data.get("ts", "") > newest[k].data.get("ts", ""):
            newest[k] = r
    out = []
    for e in catalog.get("entries", []):
        if e.get("platform") not in platforms:
            continue
        k = (e.get("platform"), e.get("adapterId"))
        r = newest.get(k)
        if r is None:
            out.append({"adapterId": e.get("adapterId"), "variant": e.get("variant"), "state": "no result in this dir",
                        "detail": f"catalog models {', '.join(e.get('modelIds') or []) or 'none'}"})
        elif r.failed:
            out.append({"adapterId": e.get("adapterId"), "variant": e.get("variant"), "state": "newest result fails",
                        "detail": _short((r.error or {}).get("message") or r.data.get("sanityNote") or "sanity fail")})
    return out


def render(results: list[Result], groups: list[Group], logs: dict, thermal_files: dict, catalog: dict | None,
           scores: dict | None, smoke: bool, missing_quality: list[Group], warmups: list[Result] | None = None,
           roots: Iterable[Path] = ()) -> tuple[str, dict]:
    warmups = list(warmups or [])
    n_sec = [0]

    def sec(title: str) -> list[str]:
        n_sec[0] += 1
        return ["", f"## {n_sec[0]}. {title}", ""]

    L = ["# Deviations", "",
         "Every result with an error or a failed sanity check (warm-ups included; they never enter the latency "
         "statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and "
         "measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts."]
    fr = failed_results(results, warmups)
    nfail, nwf = sum(g["failed"] for g in fr), sum(g["warmupFailed"] for g in fr)
    L += sec(f"Failed results ({nfail} of {len(results) + len(warmups)} results incl. {len(warmups)} warm-ups; "
             f"{nwf} of the failures are warm-ups; {len(fr)} systems: adapter x model x backend x phone)")
    if fr:
        L += ["| Phone | Adapter | Model | Backend | Failed / attempts | Of which warm-up | Errors (phase) | Newest run | First error / sanity note |",
              "|---|---|---|---|---|---|---|---|---|"]
        for g in fr:
            L.append(f"| {g['phone']} | {g['adapterId']} | {g['modelId']} | {g['backend']} | {g['failed']} / {g['attempts']} | "
                     f"{g['warmupFailed']} | {g['errors']} ({', '.join(sorted(g['phases'])) or '–'}) | "
                     f"{'fails' if g['lastFailed'] else 'passes'} | {_short(g['first'])} |")
        errs = sorted([r for r in list(results) + warmups if r.error],
                      key=lambda r: (_phone(r.data), str(r.data.get("adapterId")), str(r.data.get("ts", ""))))
        if errs:
            L += ["", f"Results with `error` ({len(errs)}):", "",
                  "| Phone | Adapter | Model | Backend | Input | Repeat | Warm-up | Phase | Error |",
                  "|---|---|---|---|---|---|---|---|---|"]
            for r in errs[:MAX_ROWS]:
                rep = r.data.get("repeat") or {}
                L.append(f"| {_phone(r.data)} | {r.data.get('adapterId')} | {(r.data.get('model') or {}).get('id')} | "
                         f"{backend_label(r.system)} | {(r.data.get('input') or {}).get('id')} | "
                         f"r{rep.get('index')} | {'warm-up' if r.warmup else 'no'} | {r.error.get('phase') or '–'} | "
                         f"{_short(r.error.get('message'), 100)} |")
            if len(errs) > MAX_ROWS:
                L.append(f"\n+{len(errs) - MAX_ROWS} more")
    else:
        L.append("None.")
    df = driver_findings(logs)
    L += sec(f"Driver incidents ({len(logs)} driver log(s))")
    bad = [p for p in df["plans"] if p.get("status") in BAD_STATUS]
    if not logs:
        L.append("No driver logs (`driver-log-*.jsonl`) under the input dir.")
    if bad or df["unfinishedRuns"]:
        L += ["Plans that did not finish normally (result files / expected as logged in `plan-finished`):", "",
              "| Log | Target | Plan | Status | Results / expected (driver log) |", "|---|---|---|---|---|"]
        L += [f"| {p['log']} | {p['target']} | {p['planId']} | {p['status']} | {fmt(p['results'])} / {fmt(p['expected'])} |"
              for p in bad]
        L += [f"| {x['log']} | {x['target']} | {Path(str(x['planArg'])).stem if x['planArg'] else '–'} | no `plan-finished` "
              f"(driver stopped early or still running) | – |" for x in df["unfinishedRuns"]]
        L.append("")
    if df["events"]:
        L += ["| Log | Event | Target | Plan | Detail |", "|---|---|---|---|---|"]
        for e in df["events"]:
            stall = (f"{e.get('note') or 'no new result'} ({e.get('results')}/{e.get('expected')} results, idle "
                     f"{e.get('idleS')} s)") if e.get("event") == "stalled" else ""
            detail = e.get("error") or stall or (f"{e.get('adapterId')} {e.get('modelId')}" if e.get("adapterId") else "") \
                     or (f"after {e.get('elapsedS')} s" if e.get("elapsedS") is not None else "")
            L.append(f"| {e['log']} | {e.get('event')} | {e.get('target')} | {e.get('planId') or e.get('label') or '–'} | {_short(detail)} |")
    elif logs:
        L.append("No adapter-crash / stalled / disconnected / driver-error / gate-timeout / background / locked events.")
    inval = [p for p in df["plans"] if p.get("schemaInvalid")]
    if inval:
        L += ["", "Schema-invalid results: " + ", ".join(f"{p['planId']} ({p['schemaInvalid']})" for p in inval)]
    L += sec("Thermal gate")
    L.append(f"{df['gates']} gated block(s); {len(df['gateWaits'])} waited.")
    if df["gateWaits"]:
        L += ["", "| Log | Target | Block | Waited (s) | Polls | Max battery °C | Max thermal status | iOS state | Timed out |",
              "|---|---|---|---|---|---|---|---|---|"]
        for w in df["gateWaits"]:
            L.append(f"| {w['log']} | {w['target']} | {w['label']} | {w['waitedS']:.0f} | {w['polls']} | "
                     f"{fmt(w['maxBatteryC'])} | {fmt(w['maxStatus'])} | {w['iosState'] or '–'} | {'yes' if w['timeout'] else 'no'} |")
    # the driver copies each plan's thermal.json to <out>/thermal/<planId>/ and also logs it in plan-finished: list a
    # file only when no driver log already reported that plan
    logged = {t.get("planId") for t in df["thermal"]}
    states = [(t["source"], t["thermal"]) for t in df["thermal"]] + \
             [(str(p), d) for p, d in thermal_files.items() if not (isinstance(d, dict) and d.get("planId") in logged)]
    if states:
        L += ["", "App-reported thermal state per plan (`thermal.json`):", ""]
        for src, t in states:
            st = {k: (v.get("state") if isinstance(v, dict) else v) for k, v in t.items() if k in ("start", "end")}
            L.append(f"- {src}: {st or _short(str(t))}")
    else:
        L += ["", "No app-reported thermal state (`thermal.json`) in this run: binaries built before C7 or Android "
                  "release without it; the iOS gate was a no-op."]
    L += sec("Steps that did not run")
    sess = [s for s in df["sessions"] if s["scheduled"]]
    if sess:
        L += ["| Log | Target | Command | Scheduled steps | Results pulled | Adapter crashes | Not run | Finished | Skipped before scheduling |",
              "|---|---|---|---|---|---|---|---|---|"]
        for s in sess:
            sk = s["skipped"]
            skipped = "; ".join(f"{k}: {len(v) if isinstance(v, list) else v}" for k, v in sk.items()
                                if (isinstance(v, list) and v) or (not isinstance(v, list) and v))
            not_run = max(0, s["scheduled"] - s["results"] - s["crashes"])
            L.append(f"| {s['log']} | {s['target']} | {s['command']} | {s['scheduled']} | {s['results']} | "
                     f"{s['crashes']} | {not_run} | {'yes' if s['finished'] else 'no (log ends early)'} | {skipped or '–'} |")
        reasons: dict[tuple, int] = {}
        for s_ in sess:
            for k, v in s_["skipped"].items():
                if isinstance(v, list):
                    for item in v:
                        if isinstance(item, dict):
                            key = (s_["target"], k, item.get("adapterId"), item.get("reason"))
                        else:
                            key = (s_["target"], k, str(item), "")
                        reasons[key] = reasons.get(key, 0) + 1
        if reasons:
            L += ["", "Skipped before scheduling (driver reasons, deduplicated over sessions):", "",
                  "| Target | Variant | Adapter | Reason | Sessions |", "|---|---|---|---|---|"]
            for (t, k, a, why), n in sorted(reasons.items(), key=lambda kv: tuple(map(str, kv[0]))):
                L.append(f"| {t} | {k} | {a} | {_short(why, 120)} | {n} |")
        L.append("")
    short_plans = [p for p in df["plans"] if (p.get("expected") or 0) > (p.get("results") or 0)]
    for p in short_plans:
        L.append(f"- {p['planId']}: {p['results']} of {p['expected']} expected results (driver log)")
    rows, unresolved = steps_not_run(df["plans"], list(results) + warmups, roots)
    if rows:
        L += ["", f"Steps x inputs with fewer result files (warm-ups included) than warm-ups + repeats of the plan "
                  f"file as it is now ({len(rows)}):", "",
              "| Target | Plan | Adapter | Model | Backend | Input | Result files / planned |",
              "|---|---|---|---|---|---|---|"]
        names = backend_names(list(results) + warmups)
        for r in rows[:MAX_ROWS]:
            bl = names.get((r["adapterId"], r["modelId"], r["backend"])) or r["backend"] or "default"
            L.append(f"| {r['target']} | {r['planId']} | {r['adapterId']} | {r['modelId']} | {bl} | "
                     f"{r['input']} | {r['got']} / {r['expected']} |")
        if len(rows) > MAX_ROWS:
            L.append(f"\n+{len(rows) - MAX_ROWS} more")
    for p in unresolved:
        L.append(f"- {p['planId']}: plan file `{p['planArg']}` not found, steps not listed")
    if not sess and not short_plans and not rows:
        L.append("No scheduled sessions in the driver logs." if not df["plans"] else "Every plan delivered its results.")
    if smoke:
        cov = catalog_coverage(catalog, results)
        L += sec(f"Smoke catalog coverage ({len(cov)} entr{'y' if len(cov) == 1 else 'ies'} not green)")
        if catalog is None:
            L.append("No smoke catalog given.")
        elif cov:
            L += ["| Adapter | Variant | State | Detail |", "|---|---|---|---|"]
            L += [f"| {c['adapterId']} | {c['variant']} | {c['state']} | {c['detail']} |" for c in cov]
        else:
            L.append("Every catalog adapter of these platforms has a passing newest result.")
    L += sec("Quality bars not met (plan section 6)")
    ff = failing_flags(scores)
    if scores is None:
        L.append("No `scores.json`: quality not scored" + (" (smoke run)." if smoke else "."))
    elif ff:
        L += ["| System | Task | Flag | Value | Threshold | Rule |", "|---|---|---|---|---|---|"]
        for e in scores.get("entries", []):
            for f in e.get("flags", []):
                if f.get("pass") is False:
                    L.append(f"| {_short(e.get('systemLabel'), 200)} | {e.get('task')} {e.get('dataset')}/{e.get('subset')} | "
                             f"{f.get('id')} | {fmt(f.get('value'))} | {fmt(f.get('threshold'))} | {_short(f.get('rule'), 90)} |")
    else:
        L.append("Every scored system meets every bar.")
    L += sec("Measurement gaps")
    thermal_by_plan: dict = {}
    for p, d in thermal_files.items():
        if isinstance(d, dict):
            thermal_by_plan[d.get("planId") or str(p)] = d
    for t in df["thermal"]:
        if isinstance(t["thermal"], dict):
            thermal_by_plan[t.get("planId") or t["source"]] = t["thermal"]
    target_phone = {}
    for r in list(results) + warmups:
        target_phone.setdefault(r.data.get("planId"), _phone(r.data))
    planned = []
    for p in df["plans"]:
        plan = resolve_plan(p.get("planArg"), roots)
        for step in (plan or {}).get("steps", []):
            planned.append((target_phone.get(p.get("planId")) or str(p.get("target")), step.get("adapterId"),
                            step.get("modelId"), step.get("backend")))
    gaps = measurement_gaps(results, warmups, thermal_by_plan, planned)
    if gaps:
        L += ["| Gap | System (phone · adapter · model · backend) / plan | Count | Detail |", "|---|---|---|---|"]
        L += [f"| {g} | {s_} | {n} | {d} |" for g, s_, n, d in gaps]
    stale = [g for g in groups if g.mem_stale]
    bullets = []
    if stale:
        bullets.append(f"- Memory probe returned the baseline for loaded and peak (Android probe bug, RNE finding 29) in "
                       f"{len(stale)} group(s); those memory columns are not real: "
                       + ", ".join(sorted({f"{g.sys.get('adapterId')} ({g.sys.get('phoneModel')})" for g in stale})[:12]))
    nomem = [g for g in groups if g.stats["memPeakMb"]["n"] == 0]
    if nomem:
        bullets.append(f"- {len(nomem)} of {len(groups)} groups have no memory block.")
    nocold = [g for g in groups if g.stats["loadColdMs"]["n"] == 0]
    if nocold:
        bullets.append(f"- `loadColdMs` is missing in {len(nocold)} of {len(groups)} groups (only `loadWarmMs` recorded).")
    if missing_quality:
        bullets.append(f"- {len(missing_quality)} group(s) of a scored task have no quality entry (plotted on the "
                       "latency-only strip): " + ", ".join(sorted({g.label for g in missing_quality})[:20]))
    sim = [g for g in groups if g.sys.get("isSimulator")]
    if sim:
        bullets.append(f"- {len(sim)} group(s) are from a simulator/emulator: smoke evidence, not measurements.")
    if bullets:
        L += ([""] if gaps else []) + bullets
    if not gaps and not bullets:
        L.append("None.")
    summary = {"failedResults": nfail, "failedWarmups": nwf, "failedSystems": len(fr), "badPlans": len(bad),
               "unfinishedRuns": len(df["unfinishedRuns"]), "driverEvents": len(df["events"]),
               "gateWaits": len(df["gateWaits"]), "stepsNotRun": len(rows), "measurementGaps": len(gaps),
               "qualityFlags": sum(len(v) for v in ff.values())}
    return "\n".join(L) + "\n", summary
