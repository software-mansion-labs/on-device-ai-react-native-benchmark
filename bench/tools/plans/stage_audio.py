#!/usr/bin/env python3
"""Decode dataset audio to 16 kHz mono PCM16 WAV (D0). Runs in the datasets venv (soundfile):

  bench/data/datasets/.venv/bin/python -I bench/tools/plans/stage_audio.py pairs.json

pairs.json = [[src, dst], ...]. LibriSpeech FLAC and FLEURS 32-bit float WAV -> PCM16 WAV (whisper.rn and the other
STT adapters read 16 kHz mono PCM16). No resampling: a source that is not 16 kHz is an error. Existing dst files are
kept. Called by tools/plans/datafiles.py (genplan.py and driver.py seed-data); never imported by them.
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import soundfile as sf


def main(argv: list[str]) -> int:
    pairs = json.load(open(argv[1])) if len(argv) > 1 else json.load(sys.stdin)
    done = skipped = 0
    for src, dst in pairs:
        if os.path.exists(dst):
            skipped += 1
            continue
        data, rate = sf.read(src, dtype="float32", always_2d=True)
        if rate != 16000:
            print(f"error: {src}: {rate} Hz, expected 16000 (no resampling here)", file=sys.stderr)
            return 2
        mono = data.mean(axis=1) if data.shape[1] > 1 else data[:, 0]
        mono = np.clip(mono, -1.0, 1.0)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        tmp = dst + ".part"
        sf.write(tmp, mono, 16000, subtype="PCM_16", format="WAV")
        os.replace(tmp, dst)
        done += 1
    print(json.dumps({"staged": done, "present": skipped}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
