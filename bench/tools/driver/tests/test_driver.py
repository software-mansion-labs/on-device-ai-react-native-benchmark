"""Unit tests for the host driver (no device needed): expected result count, plan timeout, stall watchdog, model folder
resolution, pending-plan cleanup, stay-on restore, battery saver guard (kept off between plans, explicit restore),
thermal.json placement. Run: <any python with pytest> -m pytest
bench/tools/driver/tests (the scoring venv has pytest)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import driver as d  # noqa: E402


def _plan(mode="measure", settings=None, steps=None, plan_id="p1"):
    steps = steps or [
        {"adapterId": "a/llm", "modelId": "m1", "inputs": [{"id": f"ds:{i}"} for i in range(4)]},
        {"adapterId": "b/llm", "modelId": "m2", "backend": "cpu", "inputs": [{"id": f"ds:{i}"} for i in range(4)]},
    ]
    p = {"schemaVersion": "1.0.0", "planId": plan_id, "mode": mode, "steps": steps}
    if settings is not None:
        p["settings"] = settings
    return p


# ---- expected result count + timeout ---------------------------------------------------------------------------

def test_expected_smoke_is_one_per_input_and_ignores_repeats():
    assert d.expected_results(_plan("smoke", {"warmups": 3, "repeats": 20})) == 8


def test_expected_measure_counts_every_warmup_and_repeat():
    assert d.expected_results(_plan("measure", {"warmups": 3, "repeats": 20, "interleave": True})) == 2 * 4 * 23
    assert d.expected_results(_plan("measure", {"warmups": 3, "repeats": 20, "interleave": False})) == 2 * 4 * 23


def test_expected_measure_defaults_are_3_plus_20():
    assert d.expected_results(_plan("measure")) == 8 * 23
    assert d.expected_results(_plan("measure", {"warmups": 0, "repeats": 1})) == 8


def test_expected_dedups_identical_run_ids():
    st = {"adapterId": "a/llm", "modelId": "m1", "inputs": [{"id": "ds:0"}]}
    assert d.expected_results(_plan("measure", {"warmups": 1, "repeats": 2}, [st, dict(st)])) == 3
    st2 = {**st, "backend": "gpu"}
    assert d.expected_results(_plan("measure", {"warmups": 1, "repeats": 2}, [st, st2])) == 6


def test_d1_pilot_shape():
    steps = [{"adapterId": f"x{i}", "modelId": "m", "inputs": [{"id": f"ds:{k}"} for k in range(4)]} for i in range(5)]
    n = d.expected_results(_plan("measure", {"warmups": 3, "repeats": 20, "interleave": True}, steps))
    assert n == 460
    assert d.plan_timeout_s(n) == 180 + 150 * 460


def test_timeout_debug_extra_and_cap():
    assert d.plan_timeout_s(1) == 330
    assert d.plan_timeout_s(1, debug=True) == 570
    assert d.plan_timeout_s(10_000) == d.TIMEOUT_CAP_S


# ---- stall watchdog ----------------------------------------------------------------------------------------------

def test_watch_stalls_without_progress():
    w = d.ProgressWatch(100, t0=0)
    assert w.update(0, 5) is True
    assert not w.stalled(100)
    assert w.stalled(101)


def test_watch_resets_on_new_result():
    w = d.ProgressWatch(100, t0=0)
    w.update(0, 5)
    w.update(1, 90)
    assert w.update(1, 150) is False
    assert not w.stalled(189)
    assert w.stalled(191)
    assert w.idle_s(200) == pytest.approx(110)


def test_watch_first_observation_with_results_counts_as_progress():
    w = d.ProgressWatch(100, t0=0)
    w.update(2, 50)
    assert not w.stalled(149)
    assert w.stalled(151)


def test_watch_grace_and_disabled():
    w = d.ProgressWatch(100, t0=0, grace_s=240)
    w.update(0, 5)
    assert not w.stalled(339)
    assert w.stalled(341)
    off = d.ProgressWatch(0, t0=0)
    off.update(0, 1)
    assert not off.stalled(10 ** 9)


# ---- model folder resolution ---------------------------------------------------------------------------------------

def _mk(root: Path, folder: str, files: dict[str, int]):
    for name, size in files.items():
        p = root / folder / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(b"x" * size)


def test_resolve_by_id_folder(tmp_path):
    _mk(tmp_path, "m1", {"a.bin": 3})
    assert d.resolve_model_dir("m1", {"m1": {"files": [{"name": "a.bin", "bytes": 3}]}}, tmp_path) == (tmp_path / "m1", "model id")


def test_resolve_by_manifest_files_when_folder_name_differs(tmp_path):
    _mk(tmp_path, "qwen-rne", {"q.pte": 5, "tokenizer.json": 2})
    _mk(tmp_path, "other", {"q.pte": 4})
    man = {"qwen-rne-8da4w": {"files": [{"name": "q.pte", "bytes": 5}, {"name": "tokenizer.json", "bytes": 2}]}}
    path, how = d.resolve_model_dir("qwen-rne-8da4w", man, tmp_path)
    assert path == tmp_path / "qwen-rne" and how.startswith("manifest files")


def test_resolve_by_bench_url_and_local_dir(tmp_path):
    _mk(tmp_path, "exp", {"m.tflite": 1})
    man = {"x": {"files": [{"name": "m.tflite", "url": "bench://data/models/files/exp/m.tflite"}]},
           "y": {"localDir": "exp", "files": [{"name": "zzz"}]}}
    assert d.resolve_model_dir("x", man, tmp_path)[1] == "manifest bench:// url"
    assert d.resolve_model_dir("y", man, tmp_path) == (tmp_path / "exp", "manifest localDir")


def test_resolve_ambiguous_and_missing(tmp_path):
    _mk(tmp_path, "f1", {"a": 1})
    _mk(tmp_path, "f2", {"a": 1})
    man = {"m": {"files": [{"name": "a", "bytes": 1}]}, "n": {"files": [{"name": "b", "bytes": 1}]}}
    with pytest.raises(d.DriverError, match="several"):
        d.resolve_model_dir("m", man, tmp_path)
    with pytest.raises(d.DriverError, match="no local files"):
        d.resolve_model_dir("n", man, tmp_path)


# ---- pending plan cleanup, stay-on restore ---------------------------------------------------------------------------

def test_clear_pending_plan_only_removes_its_own_plan(tmp_path):
    ch = d.LocalChannel(tmp_path)
    (tmp_path / "runplan.json").write_text(json.dumps({"planId": "other"}))
    assert d.clear_pending_plan(ch, "p1") is None and (tmp_path / "runplan.json").exists()
    (tmp_path / "runplan.json").write_text(json.dumps({"planId": "p1"}))
    assert d.clear_pending_plan(ch, "p1") == "removed runplan.json"
    assert not (tmp_path / "runplan.json").exists()
    assert d.clear_pending_plan(ch, "p1") is None


class FakeAndroid(d.AndroidTarget):
    def __init__(self, stay="0", keyguard=False, saver=False, saver_stuck=False):
        super().__init__("fake", {"serial": "FAKE1", "platform": "android", "kind": "device"}, {}, None)
        self.stay = stay
        self.keyguard = keyguard
        self.cmds: list[str] = []
        # global settings as `settings get` prints them; saver_stuck = turning it off does not hold
        self.glob = {"low_power": "1" if saver else "0", "low_power_sticky": "1" if saver else "0",
                     "low_power_sticky_auto_disable_enabled": "0"}
        self.saver_stuck = saver_stuck

    def connected(self): return True

    def sh(self, cmd, timeout=120):
        self.cmds.append(cmd)
        if cmd.startswith("settings get global stay_on_while_plugged_in"):
            return self.stay + "\n"
        if cmd.startswith("settings put global stay_on_while_plugged_in"):
            self.stay = cmd.split()[-1]
            return ""
        if cmd == "svc power stayon true":
            self.stay = "15"
        if cmd.startswith("dumpsys window"):
            return "isKeyguardShowing=true" if self.keyguard else "isKeyguardShowing=false"
        if cmd.startswith("settings get global "):
            return self.glob.get(cmd.split()[-1], "null") + "\n"
        if cmd.startswith("settings put global "):
            k, v = cmd.split()[-2:]
            if not (self.saver_stuck and k == "low_power"):
                self.glob[k] = v
        if cmd.startswith("settings delete global "):
            self.glob.pop(cmd.split()[-1], None)
        if cmd.startswith("cmd power set-mode ") and not (self.saver_stuck and cmd.endswith("0")):
            self.glob["low_power"] = cmd.split()[-1]
        if cmd.startswith("dumpsys power"):
            return f"Battery saver is currently {'ON' if self.glob.get('low_power') == '1' else 'OFF'}\n"
        return ""


@pytest.fixture
def state_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(d, "STATE_DIR", tmp_path / "state")
    monkeypatch.setattr(d.time, "sleep", lambda s: None)
    return tmp_path / "state"


def test_stayon_restored_by_cleanup(state_dir):
    t = FakeAndroid(stay="0")
    t.prepare_for_run(d.NULL_JOURNAL)
    assert t.stay == "15" and (state_dir / "stayon-FAKE1.txt").read_text() == "0"
    d.run_cleanups()  # what Ctrl-C / SIGTERM / SIGHUP / atexit do
    assert t.stay == "0" and not (state_dir / "stayon-FAKE1.txt").exists()


def test_stayon_value_from_killed_driver_is_used(state_dir):
    state_dir.mkdir(parents=True)
    (state_dir / "stayon-FAKE1.txt").write_text("0")
    t = FakeAndroid(stay="2")  # left at "usb" by a driver that was SIGKILLed
    t.prepare_for_run(d.NULL_JOURNAL)
    t.after_runs()
    assert t.stay == "0"


def test_locked_android_is_refused_unless_allowed(state_dir):
    t = FakeAndroid(keyguard=True)
    with pytest.raises(d.DriverError, match="locked"):
        t.prepare_for_run(d.NULL_JOURNAL)
    t.after_runs()
    t2 = FakeAndroid(keyguard=True)
    t2.prepare_for_run(d.NULL_JOURNAL, allow_locked=True)
    t2.after_runs()
    assert "wm dismiss-keyguard" in t2.cmds


# ---- run_plan with a fake target: stall watchdog, thermal.json --------------------------------------------------------

class FakeTarget(d.Target):
    platform = "ios"

    def __init__(self, root: Path, on_launch=None):
        super().__init__("fake-sim", {"kind": "simulator", "platform": "ios"}, {"metro": {"nodeBin": "/nonexistent"}}, None)
        self.root = root
        self.on_launch = on_launch
        self.killed = 0

    def connected(self): return True
    def installed(self): return {"main": {"appId": "x", "build": "release"}}
    def channel(self, variant, create=False): return d.LocalChannel(self.root)

    def launch(self, variant, log_path, info):
        if self.on_launch:
            self.on_launch(self.root)

        def kill():
            self.killed += 1
        return d.Launch(lambda: True, lambda: None, kill=kill)


def test_run_plan_stalls_kills_and_clears(tmp_path, monkeypatch):
    monkeypatch.setattr(d, "validate_files", lambda *a, **k: (0, []))
    t = FakeTarget(tmp_path / "dev")
    plan = _plan("smoke", plan_id="stall-1")
    rec = d.run_plan(t, "main", plan, tmp_path / "out", log_dir=tmp_path / "logs", journal=d.NULL_JOURNAL, gate=None,
                     poll_s=0.02, stall_s=0.2)
    assert rec["status"] == "stalled" and rec["stall"]["reason"] == "stall" and rec["expected"] == 8
    assert t.killed == 1
    assert not (tmp_path / "dev" / "runplan.json").exists()


def test_run_plan_copies_thermal_json_per_plan(tmp_path, monkeypatch):
    monkeypatch.setattr(d, "validate_files", lambda *a, **k: (0, []))

    def finish(root: Path):
        r = root / "results" / "th-1"
        r.mkdir(parents=True)
        (r / "thermal.json").write_text(json.dumps({"planId": "th-1", "end": {"state": "nominal"}}))
        (root / "runplan.json.done-th-1").write_text("x")
    t = FakeTarget(tmp_path / "dev", on_launch=finish)
    rec = d.run_plan(t, "main", _plan("smoke", plan_id="th-1"), tmp_path / "out", log_dir=tmp_path / "logs",
                     journal=d.NULL_JOURNAL, gate=None, poll_s=0.02, stall_s=5)
    assert rec["status"] == "done" and t.killed == 0
    assert json.loads((tmp_path / "out" / "thermal" / "th-1" / "thermal.json").read_text())["end"]["state"] == "nominal"
    assert not (tmp_path / "out" / "thermal.json").exists()
    assert rec["appThermal"]["end"]["state"] == "nominal"


# ---- battery saver (Android) -------------------------------------------------------------------------------------------

def _events(path: Path, kind: str) -> list[dict]:
    return [e for e in map(json.loads, path.read_text().splitlines()) if e["event"] == kind] if path.exists() else []


def test_battery_saver_on_at_start_is_disabled_logged_and_kept_off(state_dir, tmp_path):
    j = d.Journal(tmp_path / "log.jsonl")
    t = FakeAndroid(saver=True)
    t.prepare_for_run(j)
    assert t.glob["low_power"] == "0" and t.glob["low_power_sticky"] == "0"
    assert t.glob["low_power_sticky_auto_disable_enabled"] == "1" and t.glob["init_protection_to_adaptive"] == "0"
    assert "cmd power set-mode 0" in t.cmds
    ev = _events(tmp_path / "log.jsonl", "battery-saver")
    assert len(ev) == 1 and ev[0]["phase"] == "start" and ev[0]["previous"]["low_power"] == "1" and ev[0]["stillOn"] is False
    saved = json.loads((state_dir / "battery-saver-FAKE1.json").read_text())
    assert saved["low_power_sticky"] == "1" and saved["init_protection_to_adaptive"] == "null"
    d.run_cleanups()  # Ctrl-C / SIGTERM / SIGHUP / atexit: the saver is never turned back on there
    assert t.glob["low_power"] == "0" and t.glob["low_power_sticky"] == "0" and "cmd power set-mode 1" not in t.cmds
    assert json.loads((state_dir / "battery-saver-FAKE1.json").read_text()) == saved
    t.after_runs()  # end of the plan: same, and kept-off is logged once per session
    assert t.glob["low_power"] == "0" and (state_dir / "battery-saver-FAKE1.json").exists()
    end = [e for e in _events(tmp_path / "log.jsonl", "battery-saver") if e["phase"] == "end"]
    assert len(end) == 1 and end[0]["action"] == "kept-off" and end[0]["original"] == saved


def test_battery_saver_second_session_does_not_restore(state_dir, tmp_path):
    t = FakeAndroid(saver=True)
    t.prepare_for_run(d.NULL_JOURNAL)
    t.after_runs()
    original = json.loads((state_dir / "battery-saver-FAKE1.json").read_text())
    assert original["low_power"] == "1"
    # next plan of the queue (new driver process), the saver is still off: nothing is written
    j = d.Journal(tmp_path / "log2.jsonl")
    t2 = FakeAndroid()
    t2.glob = dict(t.glob)
    t2.prepare_for_run(j)
    assert not any(c.startswith(("cmd power", "settings put global low_power", "settings delete")) for c in t2.cmds)
    t2.after_runs()
    assert t2.glob["low_power"] == "0" and t2.glob["low_power_sticky"] == "0"
    ev = _events(tmp_path / "log2.jsonl", "battery-saver")
    assert [(e["phase"], e["action"]) for e in ev] == [("end", "kept-off")] and ev[0]["original"] == original
    # third plan: the phone turned the saver on again in between -> disabled, the stored original values stay
    j3 = d.Journal(tmp_path / "log3.jsonl")
    t3 = FakeAndroid(saver=True)
    t3.glob["low_power_sticky_auto_disable_enabled"] = "1"
    t3.prepare_for_run(j3)
    assert t3.glob["low_power"] == "0" and "cmd power set-mode 0" in t3.cmds
    ev = _events(tmp_path / "log3.jsonl", "battery-saver")
    assert ev[0]["action"] == "disabled" and ev[0]["previous"]["low_power_sticky_auto_disable_enabled"] == "1"
    d.run_cleanups()
    t3.after_runs()
    assert json.loads((state_dir / "battery-saver-FAKE1.json").read_text()) == original
    assert t3.glob["low_power"] == "0"
    assert [e["action"] for e in _events(tmp_path / "log3.jsonl", "battery-saver")] == ["disabled", "kept-off"]


def test_restore_battery_saver_command_restores_and_unlinks(state_dir, monkeypatch, capsys):
    t = FakeAndroid(saver=True)
    t.prepare_for_run(d.NULL_JOURNAL)
    t.after_runs()
    t2 = FakeAndroid()
    t2.glob = dict(t.glob)
    monkeypatch.setattr(d, "load_config", lambda *a, **k: {})
    monkeypatch.setattr(d, "make_target", lambda *a, **k: t2)
    assert d.main(["restore-battery-saver", "fake"]) == 0
    assert t2.glob["low_power"] == "1" and t2.glob["low_power_sticky"] == "1" and "init_protection_to_adaptive" not in t2.glob
    assert "cmd power set-mode 1" in t2.cmds
    assert not (state_dir / "battery-saver-FAKE1.json").exists()
    assert "restored" in capsys.readouterr().out
    t3 = FakeAndroid()
    monkeypatch.setattr(d, "make_target", lambda *a, **k: t3)
    assert d.main(["restore-battery-saver", "fake"]) == 0  # no state file: says so, changes nothing
    assert "nothing to restore" in capsys.readouterr().out and not t3.cmds


def test_run_restore_battery_saver_flag_restores_at_the_end(state_dir, tmp_path, monkeypatch):
    plan = tmp_path / "plan.json"
    plan.write_text(json.dumps(_plan("measure", plan_id="rb-1")))
    monkeypatch.setattr(d, "load_config", lambda *a, **k: {})

    def fake_run_plan(t, variant, plan, out_dir, *, journal, keep_battery_saver=False, **k):
        t.prepare_for_run(journal, keep_battery_saver=keep_battery_saver)
        return {"status": "done"}
    monkeypatch.setattr(d, "run_plan", fake_run_plan)
    t = FakeAndroid(saver=True)
    monkeypatch.setattr(d, "make_target", lambda *a, **k: t)
    assert d.main(["run", "fake", "main", str(plan), "--out", str(tmp_path / "out")]) == 0
    assert t.glob["low_power"] == "0" and (state_dir / "battery-saver-FAKE1.json").exists()
    # the last plan of the queue, interrupted: still no restore
    t2 = FakeAndroid()
    t2.glob = dict(t.glob)
    monkeypatch.setattr(d, "make_target", lambda *a, **k: t2)

    def interrupted(*a, **k):
        raise KeyboardInterrupt("signal 15")
    monkeypatch.setattr(d, "run_plan", interrupted)
    assert d.main(["run", "fake", "main", str(plan), "--out", str(tmp_path / "out"), "--restore-battery-saver"]) == 130
    assert t2.glob["low_power"] == "0" and (state_dir / "battery-saver-FAKE1.json").exists()
    # the last plan of the queue, finished: restored
    t3 = FakeAndroid()
    t3.glob = dict(t2.glob)
    monkeypatch.setattr(d, "make_target", lambda *a, **k: t3)
    monkeypatch.setattr(d, "run_plan", fake_run_plan)
    assert d.main(["run", "fake", "main", str(plan), "--out", str(tmp_path / "out"), "--restore-battery-saver"]) == 0
    assert t3.glob["low_power"] == "1" and t3.glob["low_power_sticky"] == "1" and "cmd power set-mode 1" in t3.cmds
    assert not (state_dir / "battery-saver-FAKE1.json").exists()
    logs = sorted((tmp_path / "out" / "driver-logs").glob("*.jsonl"))
    ev = [e for f in logs for e in _events(f, "battery-saver") if e["phase"] == "end"]
    assert [e["action"] for e in ev] == ["kept-off", "kept-off", "restored"]


def test_battery_saver_off_at_start_changes_nothing(state_dir):
    t = FakeAndroid()
    t.prepare_for_run(d.NULL_JOURNAL)
    assert not any(c.startswith(("cmd power", "settings put global low_power")) for c in t.cmds)
    assert not (state_dir / "battery-saver-FAKE1.json").exists()
    t.after_runs()


def test_battery_saver_still_on_is_refused_unless_kept(state_dir, tmp_path):
    j = d.Journal(tmp_path / "log.jsonl")
    t = FakeAndroid(saver=True, saver_stuck=True)
    with pytest.raises(d.BatterySaverOn, match="battery saver is still on"):
        t.prepare_for_run(j)
    assert _events(tmp_path / "log.jsonl", "battery-saver")[0]["stillOn"] is True
    t.after_runs()  # not restored: the state file keeps the original values for `restore-battery-saver`
    assert json.loads((state_dir / "battery-saver-FAKE1.json").read_text())["low_power_sticky"] == "1"
    assert "cmd power set-mode 1" not in t.cmds
    (state_dir / "battery-saver-FAKE1.json").unlink()
    t2 = FakeAndroid(saver=True, saver_stuck=True)
    t2.prepare_for_run(j, keep_battery_saver=True)
    assert "cmd power set-mode 0" not in t2.cmds
    assert _events(tmp_path / "log.jsonl", "battery-saver")[-1]["action"] == "kept"
    t2.after_runs()


class FakeAndroidRun(FakeAndroid):
    """Flips battery saver on during the first wait-loop poll, finishes on the third."""

    def __init__(self, root: Path):
        super().__init__()
        self.root = root
        self.polls = 0

    def connected(self): return True
    def installed(self): return {"main": {"appId": "x", "build": "release"}}
    def channel(self, variant, create=False): return d.LocalChannel(self.root)

    def launch(self, variant, log_path, info):
        def alive():
            self.polls += 1
            if self.polls == 1:
                r = self.root / "results" / "bs-1"
                r.mkdir(parents=True)
                (r / "a.json").write_text("{}")
                self.glob["low_power"] = self.glob["low_power_sticky"] = "1"  # the phone hit 20 %
            if self.polls == 3:
                (self.root / "runplan.json.done-bs-1").write_text("x")
            return True
        return d.Launch(alive, lambda: None)


def test_battery_saver_flip_mid_run_is_logged_and_disabled(state_dir, tmp_path, monkeypatch):
    monkeypatch.setattr(d, "validate_files", lambda *a, **k: (0, []))
    monkeypatch.setattr(d, "BATTERY_SAVER_POLL_S", 0)
    j = d.Journal(tmp_path / "log.jsonl")
    t = FakeAndroidRun(tmp_path / "dev")
    rec = d.run_plan(t, "main", _plan("smoke", plan_id="bs-1"), tmp_path / "out", log_dir=tmp_path / "logs", journal=j,
                     gate=None, poll_s=0.01, stall_s=5)
    assert rec["status"] == "done"
    inc = rec["batterySaverIncidents"]
    assert len(inc) == 1 and inc[0]["results"] == 1 and inc[0]["expected"] == 8 and inc[0]["stillOn"] is False
    assert t.glob["low_power"] == "0" and t.glob["low_power_sticky"] == "0"
    ev = _events(tmp_path / "log.jsonl", "battery-saver")
    assert len(ev) == 1 and ev[0]["phase"] == "mid-run" and ev[0]["results"] == 1 and ev[0]["planId"] == "bs-1"
    assert _events(tmp_path / "log.jsonl", "plan-finished")[0]["batterySaverIncidents"][0]["results"] == 1
    t.after_runs()


# ---- stall watchdog: overwritten files and stale results ---------------------------------------------

def test_watch_fingerprint_change_with_flat_count_is_progress():
    # the app overwrote r0..r36 of a planId whose results were still on the device: count flat, files changing
    w = d.ProgressWatch(100, t0=0)
    assert w.update(37, 5, fingerprint=(("a.json", 100),)) is True
    assert w.update(37, 90, fingerprint=(("a.json", 120),)) is False  # no progress line, but the idle clock resets
    assert not w.stalled(189)
    assert w.stalled(191)
    # same fingerprint again: no reset
    w.update(37, 150, fingerprint=(("a.json", 120),))
    assert w.stalled(191)


def test_watch_fingerprint_none_keeps_count_semantics():
    w = d.ProgressWatch(100, t0=0)
    w.update(0, 5)
    w.update(0, 50, fingerprint=None)
    assert w.stalled(106)


class _FakeChannel(d.Channel):
    name = "fake"
    can_remove = True

    def __init__(self, files):
        self.files = dict(files)
        self.removed = []

    def listdir(self, rel):
        pre = rel.rstrip("/") + "/"
        return sorted({f[len(pre):].split("/")[0] for f in self.files if f.startswith(pre)})

    def remove(self, rel):
        self.removed.append(rel)
        self.files = {f: v for f, v in self.files.items() if not f.startswith(rel.rstrip("/") + "/")}


def test_stale_results_lists_only_result_json():
    ch = _FakeChannel({"results/p1/a__r0.json": 1, "results/p1/thermal.json": 1, "results/p1/x.f32": 1,
                       "results/p2/b__r0.json": 1})
    assert d.stale_results(ch, "p1") == ["a__r0.json"]
    assert d.stale_results(ch, "p3") == []


def test_summarize_result_measure_results_read_ok_or_err_not_skipped():
    base = {"adapterId": "a/b", "model": {"id": "m"}, "backend": {"kind": "cpu"}, "timing": {"e2eMs": 12.0}}
    assert d.summarize_result({**base, "sanity": "skipped"}).startswith("ok  ")
    assert d.summarize_result({**base, "sanity": "skipped", "error": {"phase": "run", "message": "boom"}}).startswith("ERR ")
    assert d.summarize_result({**base, "sanity": "pass"}).startswith("pass")
    assert d.summarize_result({**base, "sanity": "fail"}).startswith("fail")


def test_logfilter_keeps_only_bench_app_lines():
    import logfilter
    log = b"""--------- beginning of main
12-16 11:00:00.000  5000  5001 I ReactNativeJS: already running before the buffer starts
12-16 11:00:00.100  9000  9001 W AiAiSafeComms: No FACS settings found for account: someone@example.com
12-16 11:00:01.000  3350  3434 I ActivityManager: Start proc 7000:com.swmansion.bench.main/u0a318 for next-top-activity
12-16 11:00:01.100  7000  7002 I tflite  : native library line of the app
12-16 11:00:01.200  3350  3434 I ActivityManager: Killing 7000:com.swmansion.bench.main/u0a318 (adj 0): stop
12-16 11:00:01.300  3350  3434 I ActivityManager: Killing 8000:com.other.app/u0a1 (adj 900): empty
12-16 11:00:02.000  3350  3434 I ActivityManager: Start proc 7000:com.other.app/u0a1 for service
12-16 11:00:02.100  7000  7002 D OtherApp: private line under a reused pid
12-16 11:00:02.200  1965  1965 D SurfaceFlinger: layer com.swmansion.bench.main/MainActivity
"""
    kept = logfilter.filter_bytes(log).decode().splitlines()
    assert [l.split(": ", 1)[1] if ": " in l else l for l in kept] == [
        "--------- beginning of main",
        "already running before the buffer starts",
        "Start proc 7000:com.swmansion.bench.main/u0a318 for next-top-activity",
        "native library line of the app",
        "Killing 7000:com.swmansion.bench.main/u0a318 (adj 0): stop",
    ]


def test_journal_writes_portable_paths(tmp_path):
    from pathlib import Path
    j = d.Journal(tmp_path / "paths.jsonl")
    j.event("session", argv=[str(d.REPO / "bench/results/runs/x/plans/p.json"), str(Path.home() / "elsewhere")])
    line = (tmp_path / "paths.jsonl").read_text()
    assert "/path/to/on-device-ai-comparison/bench/results/runs/x/plans/p.json" in line
    assert "/Users/user/elsewhere" in line and str(Path.home()) not in line
