"""Report tasks: one Pareto chart per task per phone. The x axis metric of every task is fixed here.

`scorer` = C5 task name (`scores.json` entry `task`), `dataset` = `input.dataset` key, `subsets` = scored subsets
that get their own chart. A latency group (system x family x dataset) belongs to the task whose `families` and
`dataset` match; anything else becomes a latency-only task `<family>/<dataset>` with the family default axis.
"""
from __future__ import annotations

# Per-result metrics the report can put on an x axis (all lower = better). `rtf` and `tailLatencyMs` are derived:
# see stats.derive().
X_METRICS = {
    "e2eMs": "median e2e (ms)",
    "ttftMs": "median time to first token / word (ms)",
    "rtf": "median real-time factor (e2e / audio length)",
    "tailLatencyMs": "median tail latency, end of audio feed to final text (ms)",
    "firstAudioMs": "median time to first audio (ms)",
}

TASKS: dict[str, dict] = {
    "gsm8k": {"title": "LLM, GSM8K (100)", "families": ("llm",), "dataset": "gsm8k", "scorer": "gsm8k",
              "subsets": ("all",), "x": "e2eMs"},
    "ifeval": {"title": "LLM, IFEval (100)", "families": ("llm",), "dataset": "ifeval", "scorer": "ifeval",
               "subsets": ("all",), "x": "e2eMs"},
    # Plan 2: the same model on different runtimes (Qwen3 1.7B, Gemma 4 E2B; one model per row), prompts of ~128 / ~1024 tokens, 256 new tokens, no scorer. The pooled
    # row mixes both prompt lengths; the per-input table and the speed charts (one per prompt) are the result.
    "engine": {"title": "Engine level, prompts 128 / 1024 (speed only; compare rows of the same model)", "families": ("llm",),
               "dataset": "engine", "scorer": None, "subsets": (), "x": "ttftMs",
               "extra": ("prefillTokPerS", "decodeTokPerS", "tokensIn", "tokensOut"),
               "byInput": ("ttftMs", "prefillTokPerS", "decodeTokPerS", "e2eMs", "tokensIn", "tokensOut", "memPeakMb"),
               "speedChart": "decodeTokPerS", "wps": False, "qualityRule": "engine-quality", "targetTokensOut": 256},
    "chat-latency": {"title": "LLM, short chat prompts (latency only)", "families": ("llm",),
                     "dataset": "chat-latency", "scorer": None, "subsets": (), "x": "ttftMs"},
    "bfcl": {"title": "Tool calling, BFCL simple + multiple", "families": ("tools",), "dataset": "bfcl",
             "scorer": "bfcl", "subsets": ("all",), "x": "e2eMs"},
    "structured": {"title": "Structured output (100 cases)", "families": ("structured",),
                   "dataset": "structured-output", "scorer": "structured", "subsets": ("all",), "x": "e2eMs"},
    "stt-librispeech": {"title": "STT, LibriSpeech", "families": ("stt",), "dataset": "librispeech",
                        "scorer": "stt", "subsets": ("test-clean", "test-other"), "x": "rtf"},
    "stt-fleurs": {"title": "STT, FLEURS en_us", "families": ("stt",), "dataset": "fleurs", "scorer": "stt",
                   "subsets": ("test",), "x": "rtf"},
    "stt-longform": {"title": "STT, long-form LibriSpeech", "families": ("stt",),
                     "dataset": "librispeech-longform", "scorer": "stt", "subsets": ("all",), "x": "rtf"},
    "stt-live-librispeech": {"title": "Live STT, LibriSpeech (simulated microphone)", "families": ("stt-live",),
                             "dataset": "librispeech", "scorer": "stt", "subsets": ("test-clean", "test-other"),
                             "x": "tailLatencyMs"},
    "tts": {"title": "TTS, LJ Speech text", "families": ("tts",), "dataset": "ljspeech-text", "scorer": "tts",
            "subsets": ("short", "passage"), "x": "rtf", "extra": ("firstAudioMs",)},
    "retrieval": {"title": "Embeddings, SciFact retrieval", "families": ("embed",), "dataset": "scifact",
                  "scorer": "retrieval", "subsets": ("all",), "x": "e2eMs"},
    "textvqa": {"title": "VLM, TextVQA (200)", "families": ("vlm",), "dataset": "textvqa", "scorer": "textvqa",
                "subsets": ("all",), "x": "ttftMs"},
    "classification": {"title": "Vision, ObjectNet classification", "families": ("vision",),
                       "dataset": "objectnet", "scorer": "classification", "subsets": ("all",), "x": "e2eMs"},
    "detection": {"title": "Vision, COCO detection", "families": ("vision",), "dataset": "coco",
                  "scorer": "detection", "subsets": ("all",), "x": "e2eMs"},
    "faces": {"title": "Vision, Open Images faces", "families": ("vision",), "dataset": "openimages-faces",
              "scorer": "faces", "subsets": ("all",), "x": "e2eMs"},
    "ocr-scene": {"title": "OCR, TextOCR scene text", "families": ("vision",), "dataset": "textocr",
                  "scorer": "ocr", "subsets": ("scene",), "x": "e2eMs"},
    "ocr-document": {"title": "OCR, DocLayNet pages", "families": ("vision",), "dataset": "doclaynet",
                     "scorer": "ocr", "subsets": ("document",), "x": "e2eMs"},
}

# Labels of the non-axis metrics used in tables and charts.
METRIC_LABELS = {
    "prefillTokPerS": "prefill tok/s", "decodeTokPerS": "decode tok/s", "tokensIn": "tokens in",
    "tokensOut": "tokens out", "memPeakMb": "mem MB max(peak, loaded)",
}
# Medians that are counts or sizes: per-input tables print them without a CI; token counts also print min-max, so an
# output shorter than the plan's fixed 256 new tokens is visible.
NO_CI_METRICS = ("tokensIn", "tokensOut", "memPeakMb")
RANGE_METRICS = ("tokensIn", "tokensOut")

# Axis for latency-only tasks that are not in TASKS (smoke inputs, unknown datasets).
FAMILY_DEFAULT_X = {"llm": "ttftMs", "vlm": "ttftMs", "structured": "e2eMs", "tools": "e2eMs", "stt": "rtf",
                    "stt-live": "tailLatencyMs", "tts": "rtf", "embed": "e2eMs", "vision": "e2eMs"}

# Families with text output for which words per second is computed (plan 3: words, never tokens).
WPS_FAMILIES = ("llm", "vlm", "structured", "tools")

# Families whose results carry token counts; token speeds (prefill / decode tok/s) are derived for them and shown
# only where tokens/s is fair: the engine task (same model, same tokenizer, plan 2).
TOKEN_FAMILIES = ("llm", "vlm", "structured", "tools")

# Plan section 6, printed in every report.
QUALITY_BARS = [
    ("Engine level", "A runtime's quantized model within 3 percentage points of the best runtime on GSM8K and IFEval "
                     "for the same model (same phone); otherwise its speed carries a \"lower quality\" flag",
     "engine-quality"),
    ("STT usability", "WER on LibriSpeech test-clean <= 10 %", "stt-usable"),
    ("TTS usability", "Intelligibility WER <= 5 % on the short LJ Speech sentences", "tts-usable"),
    ("Structured output", "Schema-valid rate >= 90 % to be listed as \"reliable\"", "structured-reliable"),
    ("All tasks", "Results below the bar stay in the charts, marked (hollow marker, flag suffix), never removed", None),
]


def task_for(family: str, dataset: str) -> str:
    for key, t in TASKS.items():
        if family in t["families"] and dataset == t["dataset"]:
            return key
    return f"{family}/{dataset}"


def task_conf(key: str) -> dict:
    if key in TASKS:
        return TASKS[key]
    family, dataset = key.split("/", 1)
    return {"title": f"{family}, {dataset} (latency only)", "families": (family,), "dataset": dataset,
            "scorer": None, "subsets": (), "x": FAMILY_DEFAULT_X.get(family, "e2eMs"),
            "extra": ("firstAudioMs",) if family == "tts" else ("ttftMs",) if family in ("structured", "tools") else ()}
