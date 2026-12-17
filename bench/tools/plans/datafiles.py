"""Dataset files referenced by run plans (D0). Python 3 stdlib only; shared by genplan.py and driver.py seed-data.

Device layout: a plan input refers to a dataset file by a path relative to the bench root, `data/<raw path>`, where
`<raw path>` is the manifest item's `path` under `bench/data/datasets/raw/` (`coco/val2017/000000000785.jpg`). The
harness resolves it against the app's bench root; `driver.py seed-data` pushes the file there.

Audio that the STT adapters cannot read as is gets a staged PCM16 copy under `bench/data/datasets/staged/` (gitignored):
- LibriSpeech FLAC `librispeech/<split>/<id>.flac` -> device path `data/librispeech/<split>/<id>.wav`, staged file
  `staged/librispeech/<split>/<id>.wav`;
- FLEURS 32-bit float WAV `fleurs/test/<id>.wav` -> same relative path, staged PCM16 copy;
- WAVs that already are 16 kHz mono PCM16 (LibriSpeech long-form) are pushed from raw/ unchanged.
Decoding uses soundfile in the datasets venv (`stage_audio.py`, subprocess), never imported here.

Images the app's JS decoder cannot read (it reads baseline JPEG only) get a staged JPEG copy (D3 3.7):
- PNG `doclaynet/PNG/<id>.png`, `objectnet/images/<class>/<id>.png` -> device path `data/<same>.jpg`, staged file
  `staged/<same>.jpg` (quality 95, 4:4:4, no resize; ObjectNet loses its 2 px red border), `stage_images.py`, Pillow.
"""
from __future__ import annotations

import json
import os
import struct
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BENCH = HERE.parent.parent
DATASETS = BENCH / "data" / "datasets"
RAW = DATASETS / "raw"
STAGED = DATASETS / "staged"
VENV_PY = DATASETS / ".venv" / "bin" / "python"
STAGE_SCRIPT = HERE / "stage_audio.py"
STAGE_IMAGES_SCRIPT = HERE / "stage_images.py"
DEVICE_PREFIX = "data/"


class DataFileError(Exception):
    pass


def wav_format(path: Path) -> tuple[int, int, int, int] | None:
    """(format tag, channels, sample rate, bits per sample) of a RIFF WAVE file, None if not one."""
    with open(path, "rb") as f:
        head = f.read(12)
        if len(head) < 12 or head[:4] != b"RIFF" or head[8:12] != b"WAVE":
            return None
        while True:
            ch = f.read(8)
            if len(ch) < 8:
                return None
            cid, size = ch[:4], struct.unpack("<I", ch[4:])[0]
            if cid == b"fmt ":
                body = f.read(size)
                tag, channels, rate = struct.unpack("<HHI", body[:8])
                bits = struct.unpack("<H", body[14:16])[0]
                if tag == 0xFFFE and len(body) >= 26:  # WAVE_FORMAT_EXTENSIBLE: sub-format GUID starts with the tag
                    tag = struct.unpack("<H", body[24:26])[0]
                return tag, channels, rate, bits
            f.seek(size + (size & 1), 1)


def is_pcm16_16k_mono(path: Path) -> bool:
    return wav_format(path) == (1, 1, 16000, 16)


def device_path(raw_rel: str) -> str:
    """Manifest `path` (relative to raw/) -> plan path relative to the bench root."""
    if raw_rel.endswith(".flac"):
        raw_rel = raw_rel[:-5] + ".wav"
    if raw_rel.lower().endswith(".png"):
        raw_rel = raw_rel[:-4] + ".jpg"
    return DEVICE_PREFIX + raw_rel


def is_relative_data_path(v: object) -> bool:
    """Same rule as harness-ts resolveInputPaths: no scheme, no leading '/', contains '/'."""
    if not isinstance(v, str) or not v or v.startswith("/") or "/" not in v:
        return False
    head = v.split("/", 1)[0]
    return ":" not in head


def plan_data_paths(plan: dict) -> list[str]:
    """Relative `uri` / `payload.image` paths of every input in a plan (deduplicated, plan order)."""
    seen: dict[str, None] = {}
    for st in plan.get("steps", []):
        for inp in st.get("inputs", []):
            cands = [inp.get("uri")]
            p = inp.get("payload")
            if isinstance(p, dict):
                cands.append(p.get("image"))
            for c in cands:
                if is_relative_data_path(c):
                    seen[c.removeprefix("./")] = None
    return list(seen)


def _plan_source(rel: str) -> tuple[Path, Path | None]:
    """(local file to push, conversion source or None). The local file may not exist yet when it must be staged."""
    if not rel.startswith(DEVICE_PREFIX):
        raise DataFileError(f"{rel}: dataset paths must start with '{DEVICE_PREFIX}'")
    sub = rel[len(DEVICE_PREFIX):]
    staged, raw = STAGED / sub, RAW / sub
    if staged.is_file():
        return staged, None
    if raw.is_file():
        if raw.suffix.lower() == ".wav" and not is_pcm16_16k_mono(raw):
            return staged, raw
        return raw, None
    if raw.suffix.lower() == ".wav":
        flac = raw.with_suffix(".flac")
        if flac.is_file():
            return staged, flac
    if raw.suffix.lower() == ".jpg":
        png = raw.with_suffix(".png")
        if png.is_file():
            return staged, png
    raise DataFileError(f"{rel}: no file in {raw} (download the dataset: bench/data/datasets/README.md)")


def stage(pairs: list[tuple[Path, Path]]) -> None:
    if not pairs:
        return
    if not VENV_PY.exists():
        raise DataFileError(f"staging needs the datasets venv ({VENV_PY}); see bench/data/datasets/README.md")
    images = [(s, d) for s, d in pairs if s.suffix.lower() == ".png"]
    audio = [(s, d) for s, d in pairs if s.suffix.lower() != ".png"]
    for script, part in ((STAGE_SCRIPT, audio), (STAGE_IMAGES_SCRIPT, images)):
        if not part:
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".json", prefix="genplan-stage-", delete=False) as tf:
            json.dump([[str(s), str(d)] for s, d in part], tf)
            name = tf.name
        try:
            cp = subprocess.run([str(VENV_PY), "-I", str(script), name], capture_output=True, text=True, timeout=3600)
        finally:
            os.unlink(name)
        if cp.returncode != 0:
            raise DataFileError(f"{script.name} failed: {cp.stderr.strip() or cp.stdout.strip()}")


def local_files(rels: list[str], do_stage: bool = True) -> dict[str, Path]:
    """rel device path -> local file, staging audio first when needed (do_stage) or failing when it is missing."""
    out: dict[str, Path] = {}
    todo: list[tuple[Path, Path]] = []
    for rel in rels:
        local, conv = _plan_source(rel)
        if conv is not None:
            if not do_stage:
                raise DataFileError(f"{rel}: needs a staged copy ({local}); run without --no-stage")
            todo.append((conv, local))
        out[rel] = local
    stage(todo)
    return out
