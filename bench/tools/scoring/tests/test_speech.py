import numpy as np
import pytest
import soundfile as sf

from conftest import metric
from scoring.tasks.stt import Stt
from scoring.tasks.tts import Tts, load_audio, to_16k
from scoring.textnorm import whisper_normalize


def test_whisper_normaliser_is_upstream():
    assert whisper_normalize("Mr. Smith has twenty-five cats!") == "mister smith has 25 cats"
    assert whisper_normalize("MISTER SMITH HAS TWENTY FIVE CATS") == "mister smith has 25 cats"
    assert whisper_normalize("The colour, honour.") == "the color honor"


def test_stt_gold_perturbed_malformed(runs):
    runs.add("stt", "librispeech", "1-1-0001", {"text": "The quick brown fox jumps over the lazy dog today."}, adapter="gold/stt")
    runs.add("stt", "librispeech", "1-1-0002", {"text": "Mr. Smith has 25 cats."}, adapter="gold/stt")
    runs.add("stt", "librispeech", "2-2-0001", {"text": "Hello, world!"}, adapter="gold/stt")
    runs.add("stt", "fleurs", "111", {"text": "Dr. Smith paid $25 for 2 books."}, adapter="gold/stt")
    runs.add("stt", "librispeech-longform", "9-99", {"text": "The cat sat on the mat, and then slept well."}, adapter="gold/stt")
    # perturbed: 1 substitution in 10 words + exact second utterance -> 1 / (10 + 5)
    runs.add("stt", "librispeech", "1-1-0001", {"text": "the quick brown fox jumped over the lazy dog today"}, adapter="pert/stt")
    runs.add("stt", "librispeech", "1-1-0002", {"text": "Mister Smith has twenty five cats"}, adapter="pert/stt")
    runs.add("stt-live", "librispeech-longform", "9-99", {"text": "the cat sat on the mat and then slept"}, adapter="pert/stt")
    # malformed: error result and a non-text output -> all deletions
    runs.add("stt", "librispeech", "1-1-0001", None, adapter="bad/stt", error="crash")
    runs.add("stt", "librispeech", "1-1-0002", {"segments": []}, adapter="bad/stt")
    e = runs.score(Stt())
    for k in (("librispeech", "test-clean"), ("librispeech", "test-other"), ("fleurs", "test"), ("librispeech-longform", "all")):
        assert metric(e[(*k, "gold/stt")], "wer") == 0.0, k
    g = e[("librispeech", "test-clean", "gold/stt")]
    assert g["flags"][0]["id"] == "stt-usable" and g["flags"][0]["pass"]
    p = e[("librispeech", "test-clean", "pert/stt")]
    assert metric(p, "wer") == pytest.approx(1 / 15)
    assert metric(p, "meanUtteranceWer") == pytest.approx(0.05)
    assert metric(e[("librispeech-longform", "all", "pert/stt")], "wer") == pytest.approx(0.1)
    b = e[("librispeech", "test-clean", "bad/stt")]
    assert metric(b, "wer") == 1.0 and b["n"]["failed"] == 2 and not b["flags"][0]["pass"]


class FakeAsr:
    id = "fake-asr"

    def __init__(self, by_len):
        self.by_len = by_len

    def transcribe(self, a):
        return self.by_len[len(a)]


class FakeMos:
    id = "fake-mos"

    def score(self, a):
        return 1.0 + 4.0 * float(len(a) == 16000)


def _write_audio(root, name, seconds, sr, kind):
    t = np.arange(int(seconds * sr)) / sr
    x = (0.3 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    d = root / "tts-audio"
    d.mkdir(exist_ok=True)
    if kind == "wav":
        sf.write(d / name, x, sr, subtype="PCM_16")
    elif kind == "f32":
        (d / name).write_bytes(x.astype("<f4").tobytes())
    else:
        (d / name).write_bytes((x * 32767).astype("<i2").tobytes())
    return f"/data/user/0/app/files/bench/results/tts-audio/{name}"


def test_audio_decoding(tmp_path):
    p = _write_audio(tmp_path, "a.pcm", 1.0, 22050, "f32")
    x, sr = load_audio(tmp_path / "tts-audio" / "a.pcm", {"format": "pcm", "sampleRate": 22050})
    assert sr == 22050 and len(x) == 22050 and 0.29 < np.max(np.abs(x)) < 0.31
    _write_audio(tmp_path, "b.pcm", 1.0, 22050, "i16")
    x, _ = load_audio(tmp_path / "tts-audio" / "b.pcm", {"format": "pcm", "sampleRate": 22050})
    assert 0.29 < np.max(np.abs(x)) < 0.31
    assert len(to_16k(x, 22050)) == 16000


def test_tts_gold_perturbed_malformed(runs, monkeypatch, tmp_path):
    monkeypatch.setattr("scoring.tasks.tts.CACHE_DIR", tmp_path / "cache")
    root = runs.root
    short = _write_audio(root, "s.wav", 1.0, 24000, "wav")       # -> 16000 samples at 16 kHz
    passage = _write_audio(root, "p.pcm", 2.0, 22050, "f32")     # -> 32000 samples
    asr_gold = FakeAsr({16000: "The prison was closed in eighteen forty two.",
                        32000: "A longer synthetic passage of exactly ten words is here."})
    runs.add("tts", "ljspeech-text", "LJ000-0001", {"wavPath": short, "sampleRate": 24000}, adapter="gold/tts")
    runs.add("tts", "ljspeech-text", "LJP-000", {"wavPath": passage, "sampleRate": 22050, "format": "pcm"}, adapter="gold/tts")
    e = runs.score(Tts(), asr=asr_gold, mos=FakeMos())
    g = e[("ljspeech-text", "short", "gold/tts")]
    assert metric(g, "intelligibilityWer") == 0.0 and metric(g, "utmosv2") == 5.0
    assert g["flags"][0]["id"] == "tts-usable" and g["flags"][0]["pass"]
    assert metric(e[("ljspeech-text", "passage", "gold/tts")], "utmosv2") == 1.0

    asr_pert = FakeAsr({16000: "The prison was closed in eighteen forty two.",
                        32000: "A longer synthetic message of exactly ten words is here."})
    runs2 = type(runs)(tmp_path / "r2")
    runs2.root.mkdir()
    _write_audio(runs2.root, "s.wav", 1.0, 24000, "wav")
    _write_audio(runs2.root, "p.pcm", 2.0, 22050, "f32")
    runs2.add("tts", "ljspeech-text", "LJ000-0001", {"wavPath": short, "sampleRate": 24000}, adapter="pert/tts")
    runs2.add("tts", "ljspeech-text", "LJP-000", {"wavPath": passage, "sampleRate": 22050, "format": "pcm"}, adapter="pert/tts")
    runs2.add("tts", "ljspeech-text", "LJ000-0001", {"wavPath": "/nowhere/missing.wav"}, adapter="bad/tts")
    runs2.add("tts", "ljspeech-text", "LJP-000", None, adapter="bad/tts", error="native crash")
    monkeypatch.setattr("scoring.tasks.tts.CACHE_DIR", tmp_path / "cache2")
    e = runs2.score(Tts(), asr=asr_pert, mos=None)
    assert metric(e[("ljspeech-text", "passage", "pert/tts")], "intelligibilityWer") == pytest.approx(0.1)
    allp = e[("ljspeech-text", "all", "pert/tts")]
    n_short = len(whisper_normalize("The prison was closed in eighteen forty two.").split())
    assert metric(allp, "intelligibilityWer") == pytest.approx(1 / (n_short + 10))
    b = e[("ljspeech-text", "all", "bad/tts")]
    assert metric(b, "intelligibilityWer") == 1.0 and b["n"]["failed"] == 2
    assert {i["failure"] for i in b["items"]} == {"audio-not-found", "error"}


@pytest.mark.heavy
def test_tts_real_backends_on_macos_say(tmp_path):
    """Real Whisper large-v3 + UTMOSv2 on speech synthesised by macOS `say`. Runs only when the weights are already
    in .cache (fetch_assets.py tts) and `say` exists; never downloads anything."""
    import shutil
    import subprocess
    from scoring.common import CACHE_DIR
    if not list((CACHE_DIR / "faster-whisper").rglob("model.bin")):
        pytest.skip("Whisper large-v3 weights not downloaded (run fetch_assets.py tts)")
    if not list((CACHE_DIR / "huggingface").rglob("fold0_s42_best_model.pth")):
        pytest.skip("UTMOSv2 checkpoint not downloaded (run fetch_assets.py tts)")
    if not (shutil.which("say") and shutil.which("afconvert")):
        pytest.skip("macOS say / afconvert not available")
    from scoring.tasks.tts import FasterWhisperAsr, Utmosv2Mos, load_audio, to_16k
    text = "The quick brown fox jumps over the lazy dog."
    subprocess.run(["say", "-o", str(tmp_path / "a.aiff"), text], check=True)
    subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@22050", str(tmp_path / "a.aiff"), str(tmp_path / "a.wav")], check=True)
    x, sr = load_audio(tmp_path / "a.wav", {})
    a = to_16k(x, sr)
    hyp = FasterWhisperAsr().transcribe(a)
    assert whisper_normalize(hyp) == whisper_normalize(text)
    mos = Utmosv2Mos().score(a)
    assert 1.0 <= mos <= 5.0 and Utmosv2Mos().score(a) == pytest.approx(mos)   # seeded: deterministic
