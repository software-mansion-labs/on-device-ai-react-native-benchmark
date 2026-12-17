#!/usr/bin/env python3
"""Summarise loci.py result files: summarise.py <raw dir> <file prefix>..."""
import glob, json, statistics as st, sys


def rows(pat):
    out = []
    for f in sorted(glob.glob(pat)):
        d = json.load(open(f))
        if not d.get("firstText") or not d.get("end") or "answerWords" not in d:
            out.append({"f": f, "bad": True})
            continue
        t = d["tap"]["toolResult"].get("timestampMs")
        t = t / 1000 if t else d["tap"]["hostBefore"] + 0.1
        fa, fb = d["firstText"]["after"] - t, d["firstText"]["before"] - t
        ea, eb = d["end"]["after"] - t, d["end"]["before"] - t
        out.append({"f": f, "ttft": (fa + fb) / 2, "ttftLo": fa, "ttftHi": fb, "e2e": (ea + eb) / 2,
                    "gen": (ea + eb) / 2 - (fa + fb) / 2, "w": d["answerWords"], "c": d["answerChars"], "gaps": d.get("mergeGaps")})
    return out


for pre in sys.argv[2:]:
    r = rows(f"{sys.argv[1]}/{pre}*.json")
    ok = [x for x in r if not x.get("bad")]
    lng = [x for x in ok if x["gen"] >= 2.0]  # the 0.2 s polling makes shorter answers too noisy for a rate
    med = lambda v: round(st.median(v), 2) if v else None
    print(f"{pre}: files {len(r)}, usable {len(ok)}, zero-word {sum(1 for x in ok if x['w'] == 0)}, merge gaps {sum(x['gaps'] or 0 for x in ok)}")
    print(f"  ttft median {med([x['ttft'] for x in ok])} s (bounds {med([x['ttftLo'] for x in ok])}..{med([x['ttftHi'] for x in ok])}), "
          f"min {med([min(x['ttft'] for x in ok)])} max {med([max(x['ttft'] for x in ok)])}")
    print(f"  e2e median {med([x['e2e'] for x in ok])} s, words median {med([x['w'] for x in ok])}")
    if lng:
        wps = [x["w"] / x["gen"] for x in lng]
        print(f"  answers >= 2 s: n {len(lng)}, words/s median {med(wps)} (min {round(min(wps), 1)}, max {round(max(wps), 1)}), "
              f"pooled {round(sum(x['w'] for x in lng) / sum(x['gen'] for x in lng), 1)}, chars/4 per s median {med([x['c'] / 4 / x['gen'] for x in lng])}")
        for x in lng if len(lng) <= 4 else []:
            print(f"    {x['f'].split('/')[-1]}: ttft {x['ttft']:.2f} gen {x['gen']:.1f} s words {x['w']} wps {x['w'] / x['gen']:.1f}")
