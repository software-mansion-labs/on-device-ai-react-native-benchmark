"""Task registry and the `all` dispatch table (family + dataset key -> task)."""
from __future__ import annotations

from .bfcl import Bfcl
from .classification import Classification
from .detection import Detection
from .faces import Faces
from .gsm8k import Gsm8k
from .ifeval import IFEval
from .ocr import Ocr
from .retrieval import Retrieval
from .stt import Stt
from .structured import Structured
from .textvqa import TextVqa
from .tts import Tts

TASKS = {
    "gsm8k": Gsm8k, "ifeval": IFEval, "bfcl": Bfcl, "structured": Structured, "stt": Stt, "tts": Tts,
    "retrieval": Retrieval, "textvqa": TextVqa, "classification": Classification, "detection": Detection,
    "faces": Faces, "ocr": Ocr,
}

# (family, datasetKey) -> task name. Datasets not listed (e.g. chat-latency) are latency-only and not scored.
DISPATCH = {
    ("llm", "gsm8k"): "gsm8k",
    ("llm", "ifeval"): "ifeval",
    ("tools", "bfcl"): "bfcl",
    ("structured", "structured-output"): "structured",
    ("stt", "librispeech"): "stt", ("stt", "fleurs"): "stt", ("stt", "librispeech-longform"): "stt",
    ("stt-live", "librispeech"): "stt", ("stt-live", "fleurs"): "stt", ("stt-live", "librispeech-longform"): "stt",
    ("tts", "ljspeech-text"): "tts",
    ("embed", "scifact"): "retrieval",
    ("vlm", "textvqa"): "textvqa",
    ("vision", "objectnet"): "classification",
    ("vision", "coco"): "detection",
    ("vision", "openimages-faces"): "faces",
    ("vision", "textocr"): "ocr", ("vision", "doclaynet"): "ocr",
}
