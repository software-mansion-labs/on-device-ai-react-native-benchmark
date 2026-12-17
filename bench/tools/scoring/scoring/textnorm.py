"""Text normalisation + edit-distance counts shared by STT, TTS and OCR."""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

import jiwer


@lru_cache(maxsize=1)
def _whisper_norm():
    from .vendor.whisper_normalizers import EnglishTextNormalizer
    return EnglishTextNormalizer()


def whisper_normalize(text: str) -> str:
    """OpenAI Whisper EnglishTextNormalizer (vendored from openai/whisper v20250625), applied to both sides."""
    return _whisper_norm()(text)


def word_errors(ref_norm: str, hyp_norm: str) -> tuple[int, int, dict]:
    """(errors, refWords, detail) on already normalised strings. Empty hypothesis = all deletions."""
    ref_words = ref_norm.split()
    if not ref_words:
        raise ValueError("empty reference after normalisation")
    if not hyp_norm.split():
        return len(ref_words), len(ref_words), {"S": 0, "D": len(ref_words), "I": 0}
    o = jiwer.process_words(ref_norm, hyp_norm)
    return o.substitutions + o.deletions + o.insertions, len(ref_words), {
        "S": o.substitutions, "D": o.deletions, "I": o.insertions}


def ocr_normalize(text: str) -> str:
    """NFKC, case-fold, every whitespace run (incl. newlines) -> one space, trimmed."""
    text = unicodedata.normalize("NFKC", text)
    return re.sub(r"\s+", " ", text).strip().casefold()


def char_errors(ref: str, hyp: str) -> tuple[int, int]:
    """(character edits, reference length) on normalised strings."""
    if not ref:
        raise ValueError("empty reference")
    if not hyp:
        return len(ref), len(ref)
    o = jiwer.process_characters(ref, hyp)
    return o.substitutions + o.deletions + o.insertions, len(ref)
