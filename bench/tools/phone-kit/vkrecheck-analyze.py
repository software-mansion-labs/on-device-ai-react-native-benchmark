"""Old / new Whisper Vulkan file, paired per clip (control runs for RNE PR #1688). Read-only on results.
Usage: python3 -I bench/tools/phone-kit/vkrecheck-analyze.py <run dir name> <plan id prefix>
  e.g. 2026-12-09-rne-whisper-vulkan-check measure-2026-12-09-vkcheck-
       2026-12-11-rne-whisper-vulkan-recheck measure-2026-12-11-vkrecheck-
Per plan: WER (corpus, Whisper English normaliser, the repo scorer), clips returned as a non-speech annotation only, failures,
median RTF, cold load, peak memory, thermal start / end. Per pair: WER difference new - old with a 95 % paired bootstrap CI
(clips resampled, 10000 draws, seed 0). FLEURS as recorded also by clip peak level.
"""
import glob, json, random, re, statistics, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]; RUNS = ROOT / "bench/results/runs"; SC = ROOT / "bench/tools/scoring"
RUN = RUNS / sys.argv[1]; PRE = sys.argv[2]; SUB = "android-galaxy-s23"
TMP = Path(tempfile.mkdtemp(prefix="vkre-")); ANN = re.compile(r"\[[^\]]*\]|\([^)]*\)|[\[\]\(\) ]")
PEAK = {k.split(":")[1]: v["peak"] for k, v in json.load(open(RUNS / "2026-12-11-rne-whisper-vulkan-recheck/audio-stats.json")).items() if k.startswith("fleurs:")}
BINS = [("peak < 0.005", 0, 0.005), ("0.005-0.02", 0.005, 0.02), (">= 0.02", 0.02, 9)]
_n = [0]


def load(name):
    """name: plan name between the prefix and the time suffix. Returns {subset: {item id: row}} and plan facts, or None."""
    files = glob.glob(str(RUN / SUB / f"{PRE}{name}-[0-9]*__*__r0.json"))
    if not files:
        return None
    prefix = files[0].split("__")[0]; _n[0] += 1; out = TMP / f"s{_n[0]}.json"
    subprocess.run([str(SC / ".venv/bin/python"), "-I", "score.py", "stt", "--results", prefix + "__*", "--out", str(out), "--quiet"],
                   cwd=SC, check=True, capture_output=True)
    raw, rtf, load_ms, peak, sha, fail = {}, [], [], [], set(), 0
    for f in files:
        d = json.load(open(f)); o = d.get("output")
        if d.get("error"):
            fail += 1; raw[d["runId"]] = None; continue
        raw[d["runId"]] = (o.get("text") if isinstance(o, dict) else o) or ""
        if isinstance(o, dict) and o.get("rtf") is not None: rtf.append(o["rtf"])
        t = d.get("timing") or {}; m = d.get("memory") or {}
        if t.get("loadColdMs"): load_ms.append(t["loadColdMs"])
        if m.get("peakMb"): peak.append(m["peakMb"])
        sha.add((d["model"].get("sha256") or "")[:8])
    subsets = {}
    for e in json.load(open(out))["entries"]:
        if "items" not in e: continue
        subsets[e.get("subset") or "all"] = {str(i["id"]): dict(i, text=raw.get(i["runIds"][0])) for i in e["items"]}
    th = None
    tf = RUN / SUB / "thermal" / Path(prefix).name / "thermal.json"
    if tf.exists():
        t = json.load(open(tf)); th = "%s -> %s" % tuple((t.get(k) or {}).get("state", (t.get(k) or {}).get("status", "?")) for k in ("start", "end"))
    return dict(subsets=subsets, n=len(files), fail=fail, rtf=statistics.median(rtf) if rtf else None, load=max(load_ms) if load_ms else None,
                peak=max(peak) if peak else None, sha=",".join(sorted(sha)), thermal=th)


def wer(rows, ids=None):
    r = [v for k, v in rows.items() if ids is None or k in ids]
    return 100 * sum(i["errors"] for i in r) / sum(i["refWords"] for i in r)


def ann(rows, ids=None):
    return sum(1 for k, v in rows.items() if (ids is None or k in ids) and v["text"] is not None and not ANN.sub("", v["text"]).strip())


def paired(a, b):
    ids = sorted(set(a) & set(b)); rnd = random.Random(0); ds = []
    for _ in range(10000):
        s = [ids[rnd.randrange(len(ids))] for _ in ids]
        ds.append(100 * sum(b[i]["errors"] for i in s) / sum(b[i]["refWords"] for i in s) - 100 * sum(a[i]["errors"] for i in s) / sum(a[i]["refWords"] for i in s))
    ds.sort(); return wer(b, set(ids)) - wer(a, set(ids)), ds[249], ds[9749], len(ids)


SETS = [("FLEURS, as recorded", "fleurs"), ("FLEURS, peak 0.5", "gain"), ("LibriSpeech, as is", "ls"), ("LibriSpeech, peak 0.5", "lsgain")]
for q, pfx in [("fp16", ""), ("int8", "int8-")]:
    print(f"\n## Vulkan {q}\n\n| Set | Subset | Clips | Old WER | New WER | New - old (95 % CI) | Annotation-only old / new | Failed old / new |\n|---|---|---|---|---|---|---|---|")
    facts = []
    for label, s in SETS:
        names = [f"{pfx}{s}-old", f"{pfx}{s}-new"]
        if s == "lsgain" and not pfx: names = ["lsgain-vulkan-old", "lsgain-vulkan-new"]
        o, n = load(names[0]), load(names[1])
        for nm, p in zip(names, (o, n)):
            if p: facts.append((nm, p))
        if not o or not n:
            print(f"| {label} | | missing: {'old ' if not o else ''}{'new' if not n else ''} | | | | | |"); continue
        for sub in sorted(set(o["subsets"]) & set(n["subsets"])):
            a, b = o["subsets"][sub], n["subsets"][sub]; d, lo, hi, k = paired(a, b)
            print(f"| {label} | {sub} | {k} | {wer(a):.1f} % | {wer(b):.1f} % | {d:+.1f} pp ({lo:+.1f} to {hi:+.1f}) | {ann(a)} / {ann(b)} | {o['fail']} / {n['fail']} |")
        if s == "fleurs":
            a = next(iter(o["subsets"].values())); b = next(iter(n["subsets"].values()))
            print("\nFLEURS as recorded by clip peak level:\n\n| Peak | Clips | Old WER | New WER | Annotation-only old / new |\n|---|---|---|---|---|")
            for bl, lo_, hi_ in BINS:
                ids = {i for i in a if lo_ <= PEAK.get(i.split(":")[-1], -1) < hi_}
                if ids: print(f"| {bl} | {len(ids)} | {wer(a, ids):.1f} % | {wer(b, ids):.1f} % | {ann(a, ids)} / {ann(b, ids)} |")
            print("\n| Set | Subset | Clips | Old WER | New WER | New - old (95 % CI) | Annotation-only old / new | Failed old / new |\n|---|---|---|---|---|---|---|---|")
    print("\n| Plan | Results | Failed | File sha256 | Median RTF | Cold load | Peak memory | Thermal |\n|---|---|---|---|---|---|---|---|")
    for nm, p in facts:
        f = lambda v, u, k=1: "-" if v is None else f"{v * k:.3f}{u}" if u == "" else f"{v * k:.0f}{u}"
        print(f"| {nm} | {p['n']} | {p['fail']} | {p['sha']} | {f(p['rtf'], '')} | {f(p['load'], ' ms')} | {f(p['peak'], ' MB')} | {p['thermal'] or '-'} |")
