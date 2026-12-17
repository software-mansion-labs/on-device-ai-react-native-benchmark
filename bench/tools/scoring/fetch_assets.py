#!/usr/bin/env python3
"""One-time downloads into .cache/ (gitignored). Tests need only `nltk`; the tts scorer needs `tts`.

  .venv/bin/python -I fetch_assets.py            # nltk punkt_tab (IFEval sentence / word tokenisation), ~40 MB
  .venv/bin/python -I fetch_assets.py tts        # + Whisper large-v3 (faster-whisper, ~3.1 GB) + UTMOSv2 weights
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scoring.common import CACHE_DIR  # noqa: E402


def nltk_assets():
    import nltk
    d = CACHE_DIR / "nltk_data"
    d.mkdir(parents=True, exist_ok=True)
    nltk.download("punkt_tab", download_dir=str(d), quiet=True, raise_on_error=True)
    print("nltk punkt_tab ->", d)


def tts_assets():
    import numpy as np
    from scoring.tasks.tts import FasterWhisperAsr, Utmosv2Mos
    silence = np.zeros(16000, dtype=np.float32)
    FasterWhisperAsr()._load()
    print("whisper large-v3 ->", CACHE_DIR / "faster-whisper")
    Utmosv2Mos().score(silence)
    print("utmosv2 ->", CACHE_DIR)


if __name__ == "__main__":
    what = sys.argv[1:] or ["nltk"]
    if "nltk" in what or "all" in what or "tts" in what:
        nltk_assets()
    if "tts" in what or "all" in what:
        tts_assets()
