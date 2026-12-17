#!/usr/bin/env python3
"""Fetch the frozen subset of one dataset into raw/<key>/ and check it against its manifest.

Usage:  ../.venv/bin/python -I download.py <key>|all [--rebuild]

The selection is re-derived from the pinned source files with the fixed seed. If a manifest
exists, the derived items (ids + sha256) must match it exactly or the script fails without
touching the manifest. --rebuild (re)writes the manifest instead.
"""
import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import load_manifest, save_manifest, log  # noqa: E402

KEYS = ["gsm8k", "ifeval", "bfcl", "chat-latency", "librispeech", "librispeech-longform", "fleurs", "ljspeech-text",
        "scifact", "textvqa", "objectnet", "coco", "openimages-faces", "textocr", "doclaynet"]


def module(key):
    return importlib.import_module("sources." + key.replace("-", "_"))


def fingerprint(m):
    def fp(it):
        files = tuple(sorted((f.get("role", ""), f["sha256"]) for f in it.get("files", [])))
        return (it["id"], it.get("sha256"), files)
    return [fp(it) for it in m["items"]]


def run(key, rebuild):
    m = module(key).build()
    old = load_manifest(key)
    if old is None or rebuild:
        save_manifest(key, m)
        log("[%s] manifest written: %d items" % (key, len(m["items"])))
        return 0
    src_old = sorted((f.get("url", f.get("path")), f["sha256"]) for f in old.get("source_files", []))
    src_new = sorted((f.get("url", f.get("path")), f["sha256"]) for f in m.get("source_files", []))
    if src_old != src_new:
        log("[%s] WARNING: upstream source files changed since the manifest was made: %s"
            % (key, sorted(set(src_new) - set(src_old))))
    a, b = fingerprint(old), fingerprint(m)
    if a == b:
        log("[%s] OK: %d items match manifest" % (key, len(a)))
        return 0
    sa, sb = set(a), set(b)
    log("[%s] MISMATCH vs manifest: %d only in manifest, %d only in fresh build"
        % (key, len(sa - sb), len(sb - sa)))
    for x in sorted(sa - sb)[:10]:
        log("  manifest:", x)
    for x in sorted(sb - sa)[:10]:
        log("  fresh:   ", x)
    return 1


def main(argv):
    args = [a for a in argv if not a.startswith("--")]
    rebuild = "--rebuild" in argv
    if len(args) != 1 or (args[0] != "all" and args[0] not in KEYS):
        print(__doc__ + "\nkeys: " + ", ".join(KEYS))
        return 2
    keys = KEYS if args[0] == "all" else [args[0]]
    rc = 0
    for k in keys:
        try:
            rc |= run(k, rebuild)
        except Exception as e:  # keep going with other datasets in 'all'
            log("[%s] FAILED: %s: %s" % (k, type(e).__name__, e))
            rc |= 1
            if len(keys) == 1:
                raise
    return rc


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
