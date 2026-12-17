"""Text-to-speech quality (plan 3.4): intelligibility WER via Whisper large-v3 and naturalness via UTMOSv2.

Both models run on the Mac (never on the phone), the same for every tool:
- ASR: faster-whisper 1.2.1 (CTranslate2) with `Systran/faster-whisper-large-v3` @ edaa852 (~2.9 GB on disk, fp16 weights, loaded
  in float32 on CPU by default; `--whisper-compute-type int8` trades exactness for speed). Decoding: language en,
  beam 5, temperature 0 (no fallback), no previous-text conditioning, no VAD, timestamp tokens on (needed
  to seek correctly through passages longer than Whisper's 30 s window; without them a clause was dropped).
- MOS: UTMOSv2 (`sarulab-speech/UTMOSv2` @ cc2700d, MIT), `create_model(pretrained=True)`, input 16 kHz mono.
Weights are cached under `.cache/` (gitignored); per-audio results are cached by audio sha256 + backend id.

Audio: `output.wavPath` (device path written by the adapter) is resolved on the host by basename under the
result file's dir, `tts-audio/` next to it, or anywhere under the results roots (see common.resolve_artifact);
`output.wavBase64` is also accepted. WAV/FLAC via soundfile; `.pcm` (RunAnywhere) as raw mono samples at
`output.sampleRate`: float32 little-endian if the bytes look like it (len % 4 == 0, finite, |x| <= 4), otherwise
int16 little-endian. Everything is mixed to mono and resampled to 16 kHz (scipy resample_poly).
Reference text = ljspeech-text `text` (the string the TTS was given), Whisper-normalised like STT.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import math
from fractions import Fraction
from pathlib import Path

import numpy as np

from ..common import CACHE_DIR, Ctx, Result, Task, mean, ratio, read_jsonl, resolve_artifact
from ..textnorm import whisper_normalize, word_errors

TARGET_SR = 16000


# ------------------------------------------------------------------------------------------------ audio

def _decode_pcm(raw: bytes) -> np.ndarray:
    if len(raw) % 4 == 0 and raw:
        f = np.frombuffer(raw, dtype="<f4")
        if np.all(np.isfinite(f)) and float(np.max(np.abs(f))) <= 4.0:
            return f.astype(np.float32)
    n = len(raw) // 2 * 2
    return (np.frombuffer(raw[:n], dtype="<i2").astype(np.float32) / 32768.0)


def load_audio(src: Path | bytes, output: dict) -> tuple[np.ndarray, int]:
    import soundfile as sf
    is_pcm = (isinstance(src, Path) and src.suffix.lower() in (".pcm", ".raw")) or output.get("format") == "pcm"
    data = src.read_bytes() if isinstance(src, Path) else src
    if is_pcm and not data[:4] == b"RIFF":
        sr = int(output.get("sampleRate") or 0)
        if sr <= 0:
            raise ValueError("pcm audio without output.sampleRate")
        return _decode_pcm(data), sr
    x, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    return x.mean(axis=1), int(sr)


def to_16k(x: np.ndarray, sr: int) -> np.ndarray:
    if sr == TARGET_SR:
        return x.astype(np.float32)
    from scipy.signal import resample_poly
    fr = Fraction(TARGET_SR, sr).limit_denominator(1000)
    return resample_poly(x, fr.numerator, fr.denominator).astype(np.float32)


# ------------------------------------------------------------------------------------------------ backends

class FasterWhisperAsr:
    REVISIONS = {"large-v3": "edaa852ec7e145841d8ffdb056a99866b5f0a478"}  # Systran/faster-whisper-large-v3

    def __init__(self, model: str = "large-v3", compute_type: str = "float32", device: str = "cpu"):
        self.model_name, self.compute_type, self.device = model, compute_type, device
        self.id = f"faster-whisper-1.2.1:{model}:{compute_type}:beam5-t0-ts"
        self._m = None

    def _load(self):
        if self._m is None:
            from faster_whisper import WhisperModel
            rev = self.REVISIONS.get(self.model_name)
            self._m = WhisperModel(self.model_name, device=self.device, compute_type=self.compute_type,
                                   download_root=str(CACHE_DIR / "faster-whisper"), revision=rev)
        return self._m

    def transcribe(self, audio16k: np.ndarray) -> str:
        segs, _ = self._load().transcribe(audio16k, language="en", beam_size=5, temperature=0.0,
                                          condition_on_previous_text=False, vad_filter=False,
                                          without_timestamps=False)  # timestamps drive seeking past 30 s
        return " ".join(s.text.strip() for s in segs).strip()


class Utmosv2Mos:
    """UTMOSv2 fusion_stage3, fold 0, seed 42 (upstream default). The checkpoint is fetched with huggingface_hub at a
    pinned revision instead of upstream's `wget` call (wget is not installed on this Mac)."""
    HF_REPO = "sarulab-speech/UTMOSv2"
    HF_REVISION = "506474f2b33dc77c234d668cc419be1861899cad"
    CHECKPOINT = "fold0_s42_best_model.pth"
    id = "utmosv2@cc2700d:fusion_stage3:fold0_s42@hf-506474f"

    def __init__(self, device: str = "cpu"):
        self.device = device
        self._m = None

    def _load(self):
        if self._m is None:
            from huggingface_hub import hf_hub_download
            import utmosv2
            ckpt = hf_hub_download(self.HF_REPO, self.CHECKPOINT, revision=self.HF_REVISION)
            self._m = utmosv2.create_model(pretrained=True, checkpoint_path=ckpt, device=self.device)
        return self._m

    def score(self, audio16k: np.ndarray) -> float:
        import random
        import torch
        m = self._load()
        # UTMOSv2 picks random crops; seed every call so a score depends only on the audio
        random.seed(0)
        np.random.seed(0)
        torch.manual_seed(0)
        v = m.predict(data=audio16k, sr=TARGET_SR, device=self.device, num_workers=0, num_repetitions=1,
                      verbose=False)
        return float(np.asarray(v).reshape(-1)[0])


def _cached(backend_id: str, digest: str, fn):
    d = CACHE_DIR / "tts-scores"
    d.mkdir(parents=True, exist_ok=True)
    f = d / (hashlib.sha256(f"{backend_id}|{digest}".encode()).hexdigest()[:32] + ".json")
    if f.is_file():
        return json.loads(f.read_text())["value"]
    v = fn()
    f.write_text(json.dumps({"backend": backend_id, "audioSha256": digest, "value": v}))
    return v


# ------------------------------------------------------------------------------------------------ task

class Tts(Task):
    name = "tts"
    families = ("tts",)
    datasets = ("ljspeech-text",)
    repeats = "first"   # Whisper large-v3 per repeat is too slow; repeats of a deterministic TTS are identical
    metrics = {
        "intelligibilityWer": {"higherIsBetter": False, "primary": True, "unit": "fraction"},
        "utmosv2": {"higherIsBetter": True, "primary": False, "unit": "MOS 1-5"},
        "meanUtteranceWer": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
        "failureRate": {"higherIsBetter": False, "primary": False, "unit": "fraction"},
    }

    def __init__(self):
        self._asr = None
        self._mos = None

    def _backends(self, ctx: Ctx):
        o = ctx.options
        if self._asr is None:
            self._asr = o.get("asr") if "asr" in o else FasterWhisperAsr(
                o.get("whisper_model", "large-v3"), o.get("whisper_compute_type", "float32"))
        if self._mos is None:
            self._mos = o.get("mos") if "mos" in o else Utmosv2Mos()
        return self._asr, self._mos

    def load_gold(self, ctx: Ctx, dataset: str) -> dict:
        return {r["id"]: {"text": r["text"], "refNorm": whisper_normalize(r["text"]), "kind": r["kind"]}
                for r in read_jsonl(ctx.dataset_root / "raw" / "ljspeech-text" / "items.jsonl")}

    def subsets(self, gold_item, dataset):
        return ["all", gold_item["kind"]]

    def failure_scores(self, gold):
        n = len(gold["refNorm"].split())
        return {"errors": n, "refWords": n, "uttWer": 1.0, "mos": None}

    def score_item(self, result: Result, gold: dict, ctx: Ctx) -> dict:
        out = result.output if isinstance(result.output, dict) else None
        if out is None:
            return {**self.failure_scores(gold), "failure": "error" if result.error else "no-output"}
        if isinstance(out.get("wavBase64"), str):
            src: Path | bytes = base64.b64decode(out["wavBase64"])
        else:
            src = resolve_artifact(out.get("wavPath") or out.get("audioPath"), result, ctx.results_roots,
                                   ("tts-audio", "audio"))
            if src is None:
                return {**self.failure_scores(gold), "failure": "audio-not-found", "wavPath": out.get("wavPath")}
        try:
            x, sr = load_audio(src, out)
        except Exception as e:
            return {**self.failure_scores(gold), "failure": f"audio-unreadable: {e}"}
        if x.size == 0 or not math.isfinite(float(np.max(np.abs(x)))):
            return {**self.failure_scores(gold), "failure": "audio-empty"}
        a16 = to_16k(x, sr)
        digest = hashlib.sha256(a16.tobytes()).hexdigest()
        asr, mos = self._backends(ctx)
        row = {"audioSeconds": len(a16) / TARGET_SR, "failure": None}
        if asr is not None:
            hyp = _cached(asr.id, digest, lambda: asr.transcribe(a16))
            hn = whisper_normalize(hyp)
            err, n, det = word_errors(gold["refNorm"], hn)
            row.update({"errors": err, "refWords": n, "uttWer": err / n, "transcript": hyp, **det})
        if mos is not None:
            row["mos"] = _cached(mos.id, digest, lambda: mos.score(a16))
        return row

    def aggregate(self, rows):
        wr = [r for r in rows if "errors" in r]
        return {
            "intelligibilityWer": ratio(sum(r["errors"] for r in wr), sum(r["refWords"] for r in wr)) if wr else None,
            "meanUtteranceWer": mean(r["uttWer"] for r in wr) if wr else None,
            "utmosv2": mean(r.get("mos") for r in rows if not r.get("failure")),
            "failureRate": mean(1.0 if r.get("failure") else 0.0 for r in rows),
        }

    def flags(self, entry):
        if entry["subset"] != "short":
            return []
        v = entry["metrics"]["intelligibilityWer"]["value"]
        return [{"id": "tts-usable", "rule": "intelligibility WER <= 5 % on the short LJ Speech sentences (plan 6)",
                 "threshold": 0.05, "value": v, "pass": v is not None and v <= 0.05}]
