#!/usr/bin/env python3
"""D4: validate bench/data/developer-level/*.json (schema, file name, fixed feature keys, backend keys, evidence)."""
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "bench/tools/report"))
from benchreport.devlevel import load_dev_level  # noqa: E402

FEATURES = ["streaming", "cancellation", "structuredOutput", "toolCalling", "imageInput", "sttFile", "liveStt", "tts",
            "ttsStreaming", "embeddings", "batchEmbeddings", "rag", "modelDownload", "imageDecoding", "visionTaskApi",
            "unload"]
BACKENDS = {"cpu", "xnnpack", "gpu-metal", "gpu-opencl", "gpu-vulkan", "coreml", "mlx", "npu", "nnapi", "system"}


def main() -> int:
    d = REPO / "bench/data/developer-level"
    docs, problems = load_dev_level(d)
    for doc in docs:
        f, r = doc["_file"], doc["readiness"]
        feats = r["featuresOutOfTheBox"].get("value") or {}
        if list(feats) != FEATURES:
            problems.append(f"{f}: featuresOutOfTheBox keys must be exactly {FEATURES} in this order")
        extra = set(r["backendsReady"].get("value") or {}) - BACKENDS
        if extra:
            problems.append(f"{f}: unknown backend keys {sorted(extra)}")
        # 2026-11-20 = the D4 snapshot; 2026-12-10 = react-native-executorch refreshed for 1.0.0
        if doc.get("snapshotDate") not in ("2026-11-20", "2026-12-10"):
            problems.append(f"{f}: snapshotDate")
        for k, m in list(r.items()) + list(doc["rubric"].items()):
            v = m.get("value", m.get("score"))
            if v is not None and not m.get("evidence"):
                problems.append(f"{f}: {k} has a value but no evidence")
            if v is None and not m.get("note"):
                problems.append(f"{f}: {k} is null without a note saying why")
    print(f"{len(docs)} valid file(s)")
    for p in problems:
        print("PROBLEM", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
