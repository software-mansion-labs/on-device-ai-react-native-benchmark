"""Synthetic run directory: four systems on one phone, warm-ups, an error, repeats, a driver log, thermal.json."""
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
FIX = HERE / "fixtures"
REPO_BENCH = HERE.parents[2]

SYSTEMS = {
    "rne": dict(adapter="react-native-executorch/llm", tool="react-native-executorch", ver="0.11.0", family="llm",
                model="qwen3-1.7b-rne-xnnpack-8da4w", name="Qwen3 1.7B", quant="8da4w", backend="xnnpack"),
    "llama": dict(adapter="llama.rn/llm", tool="llama.rn", ver="0.13.0", family="llm", model="qwen3-1.7b-gguf-q4_0",
                  name="Qwen3 1.7B", quant="Q4_0", backend="cpu"),
    "nosc": dict(adapter="expo-ai/llm", tool="expo-ai", ver="0.1.2", family="llm",
                 model="apple-foundation-models-system", name="Apple FM", quant=None, backend="system"),
    "whisper": dict(adapter="whisper.rn/stt", tool="whisper.rn", ver="0.5.5", family="stt",
                    model="whisper-base.en-ggml-f16", name="Whisper base.en", quant="f16", backend="metal"),
}


def result(sysname, dataset, item, rep, warmup=False, e2e=1000.0, ttft=100.0, text="one two three four five",
           error=None, memory=None, audio=None):
    s = SYSTEMS[sysname]
    d = {
        "schemaVersion": "1.0.0", "runId": f"plan__{sysname}__{dataset}:{item}__r{rep}{'w' if warmup else ''}",
        "planId": "plan-test", "adapterId": s["adapter"], "tool": s["tool"], "toolVersion": s["ver"],
        "variant": "main", "family": s["family"],
        "model": {"id": s["model"], "name": s["name"], "file": "f", "sha256": "unverified", "bytes": 1000,
                  "quant": s["quant"]},
        "phone": {"platform": "ios", "model": "iPhone 17", "os": "iOS", "osVersion": "26.5", "isSimulator": False},
        "backend": {"kind": s["backend"]}, "mode": "measure",
        "repeat": {"index": rep, "warmup": warmup},
        "input": {"id": f"{dataset}:{item}", "dataset": dataset},
        "timing": {"e2eMs": e2e, "ttftMs": ttft, "loadWarmMs": 500.0}, "sanity": "pass",
        "ts": f"2026-11-10T10:{rep:02d}:00Z", "output": {"text": text},
    }
    if audio:
        d["input"]["durationMs"] = audio
        d["timing"]["ttftMs"] = None
    if memory:
        d["memory"] = memory
    if error:
        d["error"] = {"message": error, "phase": "run"}
        d["sanity"] = "fail"
    return d


@pytest.fixture()
def runs(tmp_path):
    root = tmp_path / "runs" / "2026-11-10"
    out = root / "ios-iphone-17"
    out.mkdir(parents=True)
    files = []
    mem = {"baselineMb": 20.0, "loadedMb": 1220.0, "peakMb": 1320.0, "disposedMb": 40.0, "metric": "phys_footprint"}
    for item in ("q1", "q2"):
        files.append(result("rne", "gsm8k", item, 0, warmup=True, e2e=9999))
        for rep in range(1, 11):   # 10 timed repeats; run 1 slower than run 10
            files.append(result("rne", "gsm8k", item, rep, e2e=1000.0 + (11 - rep) * 10, ttft=100.0, memory=mem))
        for rep in range(3):
            files.append(result("llama", "gsm8k", item, rep, e2e=2000.0 + rep, ttft=300.0))
        for rep in range(2):
            files.append(result("nosc", "gsm8k", item, rep, e2e=1500.0, ttft=50.0))
    files.append(result("llama", "gsm8k", "q1", 3, e2e=0.0, error="boom: native crash"))
    for item in ("1089-1", "1089-2"):
        files.append(result("whisper", "librispeech", item, 0, e2e=500.0, audio=5000.0, text="hello world"))
    for d in files:
        (out / (d["runId"].replace(":", "_").replace("/", "_") + ".json")).write_text(json.dumps(d))
    (out / "thermal.json").write_text(json.dumps({"start": {"state": "nominal"}, "end": {"state": "fair"}}))
    (out / "memory-baseline-ios.json").write_text(json.dumps({"metric": "phys_footprint", "baselineMb": 20.0}))
    logs = out / "driver-logs"
    logs.mkdir()
    events = [
        {"event": "session", "command": "run", "target": "iphone-17", "schedule": [["main", 5]], "skipped": {}},
        {"event": "gate-wait", "target": "iphone-17", "label": "blk1", "waitedS": 0.5, "readings": {"batteryC": 38.0, "thermalStatus": 1}},
        {"event": "gate", "target": "iphone-17", "label": "blk1", "ok": True, "waitedS": 30.0, "readings": {"batteryC": 34.0, "thermalStatus": 0}},
        {"event": "adapter-crash", "target": "iphone-17", "planId": "plan-test", "adapterId": "llama.rn/vlm", "modelId": "gemma", "log": "/tmp/x.txt"},
        {"event": "plan-finished", "target": "iphone-17", "planId": "plan-test", "status": "app-died", "results": 3, "expected": 5,
         "appThermal": {"start": {"state": "nominal"}, "end": {"state": "serious"}}},
    ]
    (logs / "driver-log-2026-11-10-10-00-00.jsonl").write_text("\n".join(json.dumps(e) for e in events) + "\n")
    (root / "scores.json").write_text((FIX / "scores.json").read_text())
    return root
