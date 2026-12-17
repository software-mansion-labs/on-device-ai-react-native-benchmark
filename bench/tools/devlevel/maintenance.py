#!/usr/bin/env python3
"""D4 (plan 4.1 `maintenance`): release cadence and issue statistics on the snapshot date.

Usage: python3 -I bench/tools/devlevel/maintenance.py [--date YYYY-MM-DD] [--out <json>]
Needs network, `npm` and an authenticated `gh`. Sources: npm registry `time` (publish dates), GitHub GraphQL.

Definitions
- releasesLast12Months: versions published to npm in the 365 days before the snapshot date, stable and
  pre-release counted separately (`stable` has no `-` in the version). MediaPipe: GitHub releases.
- issuesOpened90d / issuesClosed90d: issues (not PRs) created / closed in the 90 days before the snapshot date.
- releasesLast12Months counts stable versions only; pre-releases (nightlies, rc) are in `prereleasesLast12Months`.
- medianFirstResponseHours: over issues opened in those 90 days, hours to the first comment by someone other than
  the author, bot accounts left out. Issues with no such comment are left out of the median and counted
  (`unanswered`).
- scope `repo`: the whole repository belongs to the package. Scope `filter`: the package lives in a monorepo, only
  issues whose title, body or labels match the regex `filter` are counted (a rough lower bound).
"""
from __future__ import annotations

import argparse, datetime as dt, json, re, statistics, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]

TOOLS = [
    # result.tool, npm package(s), GitHub repo, monorepo filter: regex on title + body + labels (None = whole repo)
    ("react-native-executorch", ["react-native-executorch"], "software-mansion/react-native-executorch", None),
    ("llama.rn", ["llama.rn"], "mybigday/llama.rn", None),
    ("react-native-litert-lm", ["react-native-litert-lm"], "hung-yueh/react-native-litert-lm", None),
    ("runanywhere", ["@runanywhere/core"], "RunanywhereAI/runanywhere-sdks", r"react[- ]native|\bRN\b"),
    ("@react-native-ai/llama", ["@react-native-ai/llama"], "callstackincubator/ai", r"llama"),
    ("@react-native-ai/apple", ["@react-native-ai/apple"], "callstackincubator/ai", r"apple"),
    ("onnxruntime-react-native", ["onnxruntime-react-native"], "microsoft/onnxruntime", r"react[- ]native"),
    ("react-native-sherpa-onnx", ["react-native-sherpa-onnx"], "XDcobra/react-native-sherpa-onnx", None),
    ("whisper.rn", ["whisper.rn"], "mybigday/whisper.rn", None),
    ("react-native-fast-tflite", ["react-native-fast-tflite"], "mrousavy/react-native-fast-tflite", None),
    ("expo-ai-kit", ["expo-ai-kit"], "saidkaban/expo-ai-kit", None),
    ("expo-ai", ["expo-ai"], "expo/expo", r"expo-ai(?!-kit)\b|@expo/ai\b"),
    ("expo-local-llm", ["expo-local-llm"], "GijungKim/expo-local-llm", None),
    ("mediapipe", [], "google-ai-edge/mediapipe", None),
]


def gh(path: str):
    return json.loads(subprocess.run(["gh", "api", path], check=True, capture_output=True, text=True).stdout)


def issues_updated_since(repo: str, since: str) -> list[dict]:
    """Issues (no PRs) updated since `since`; REST listing, because issue search is refused for some organisations."""
    out, page = [], 1
    while True:
        chunk = gh(f"repos/{repo}/issues?state=all&since={since}T00:00:00Z&per_page=100&page={page}")
        out += [i for i in chunk if "pull_request" not in i]
        if len(chunk) < 100:
            return out
        page += 1


def is_bot(user: dict | None) -> bool:
    login = (user or {}).get("login") or ""
    return (user or {}).get("type") == "Bot" or login.endswith("[bot]") or login.endswith("-bot")


def ts(s: str) -> dt.datetime:
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def npm_releases(pkg: str, since: dt.datetime, until: dt.datetime) -> dict:
    t = json.loads(subprocess.run(["npm", "view", pkg, "time", "--json"], check=True, capture_output=True, text=True).stdout)
    vs = {v: ts(d) for v, d in t.items() if v not in ("created", "modified")}
    win = {v: d for v, d in vs.items() if since <= d <= until}
    return {"package": pkg, "stable": sum(1 for v in win if "-" not in v), "prerelease": sum(1 for v in win if "-" in v),
            "firstPublished": min(vs.values()).date().isoformat(), "latestPublished": max(vs.values()).date().isoformat(),
            "versionsTotal": len(vs)}


def gh_releases(repo: str, since: dt.datetime, until: dt.datetime) -> dict:
    out = subprocess.run(["gh", "api", f"repos/{repo}/releases?per_page=100"], check=True, capture_output=True, text=True).stdout
    rel = [r for r in json.loads(out) if r.get("published_at")]
    win = [r for r in rel if since <= ts(r["published_at"]) <= until]
    return {"package": f"github:{repo} releases", "stable": sum(1 for r in win if not r["prerelease"]),
            "prerelease": sum(1 for r in win if r["prerelease"]),
            "latestPublished": max(ts(r["published_at"]) for r in rel).date().isoformat() if rel else None}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=dt.date.today().isoformat())
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    until = dt.datetime.fromisoformat(a.date + "T23:59:59+00:00")
    y1, d90 = until - dt.timedelta(days=365), until - dt.timedelta(days=90)
    d90s, untils = d90.date().isoformat(), until.date().isoformat()
    tools = {}
    for tool, pkgs, repo, terms in TOOLS:
        print(tool, file=sys.stderr)
        try:
            rel = [npm_releases(p, y1, until) for p in pkgs] or [gh_releases(repo, y1, until)]
        except subprocess.CalledProcessError:
            rel = []
        try:
            resolved = gh(f"repos/{repo}")["full_name"]
        except subprocess.CalledProcessError as e:
            tools[tool] = {"repo": repo, "resolvedRepo": None, "scope": "filter" if terms else "repo", "filter": terms,
                           "error": "repository not reachable on the snapshot date: " + (e.stdout or e.stderr or "").strip()[:200],
                           "releases": rel, "releasesLast12Months": sum(r["stable"] for r in rel),
                           "prereleasesLast12Months": sum(r["prerelease"] for r in rel),
                           "issuesOpened90d": None, "issuesClosed90d": None, "unanswered": None,
                           "medianFirstResponseHours": None}
            continue
        repo_declared, repo = repo, resolved
        allrepo = issues_updated_since(repo, d90s)
        rx = re.compile(terms, re.I) if terms else None
        mine = [i for i in allrepo if not rx or rx.search(" ".join(
            [i.get("title") or "", i.get("body") or ""] + [l["name"] for l in i.get("labels", [])]))]
        opened = [i for i in mine if d90 <= ts(i["created_at"]) <= until]
        closed = [i for i in mine if i.get("closed_at") and d90 <= ts(i["closed_at"]) <= until]
        hours, unanswered = [], 0
        for i in opened:
            au = (i.get("user") or {}).get("login")
            cs = gh(f"repos/{repo}/issues/{i['number']}/comments?per_page=30") if i.get("comments") else []
            first = next((c for c in cs if (c.get("user") or {}).get("login") != au and not is_bot(c.get("user"))), None)
            if first:
                hours.append((ts(first["created_at"]) - ts(i["created_at"])).total_seconds() / 3600)
            else:
                unanswered += 1
        tools[tool] = {
            "repo": repo_declared, "resolvedRepo": repo, "scope": "filter" if terms else "repo", "filter": terms,
            "releases": rel,
            "releasesLast12Months": sum(r["stable"] for r in rel),
            "prereleasesLast12Months": sum(r["prerelease"] for r in rel),
            "issuesOpened90d": len(opened), "issuesClosed90d": len(closed),
            "unanswered": unanswered,
            "medianFirstResponseHours": round(statistics.median(hours), 1) if hours else None,
        }
    out = Path(a.out) if a.out else REPO / f"bench/data/developer-level/_snapshot/maintenance-{a.date}.json"
    out.write_text(json.dumps({"snapshotDate": a.date, "window": {"releasesFrom": y1.date().isoformat(), "issuesFrom": d90s},
                               "definitions": __doc__.split("Definitions")[1].strip(), "tools": tools}, indent=1) + "\n")
    for t, v in tools.items():
        print(f"{t:28} rel {v['releasesLast12Months']:3}  opened {v['issuesOpened90d']}  closed {v['issuesClosed90d']}  "
              f"median first response {v['medianFirstResponseHours']} h  unanswered {v['unanswered']}  [{v['scope']}]  "
              f"prerelease {v['prereleasesLast12Months']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
