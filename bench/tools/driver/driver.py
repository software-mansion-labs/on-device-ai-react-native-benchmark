#!/usr/bin/env python3
"""C7 host driver: install a bench variant, seed models, push a run-plan, wait, pull results, thermal gate, interleaving.

Python 3 stdlib only. See README.md next to this file. Run with `python3 -I bench/tools/driver/driver.py <command>`.
"""
from __future__ import annotations

import argparse
import atexit
import datetime as dt
import json
import os
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any, Callable

sys.path.insert(0, str(Path(__file__).resolve().parent))
import logfilter  # noqa: E402

HERE = Path(__file__).resolve().parent
BENCH = HERE.parent.parent
REPO = BENCH.parent
RN_APP = BENCH / "apps" / "rn"
CONFIG_PATH = HERE / "devices.json"
CATALOG_PATH = HERE / "smoke-catalog.json"
MODELS_SRC = BENCH / "data" / "models" / "files"
MANIFEST_PATH = BENCH / "data" / "models" / "manifest.json"
RESULTS_ROOT = BENCH / "results"
VALIDATE_JS = BENCH / "packages" / "schema" / "validate.js"
VARIANTS = ("main", "onnx", "native", "ra")
DEFAULT_LOG_DIR = Path("/tmp/c7-logs")
# Survives a killed driver: the stay_on_while_plugged_in value and the battery saver settings from before the first
# session that turned the saver off, per Android serial.
STATE_DIR = Path("/tmp/c7-driver-state")

# Plan timeout (README "Run lifecycle"): BASE + PER_RESULT x expected result files (+ DEBUG_EXTRA for a dev client),
# capped at CAP. The stall watchdog (--stall-timeout) is what catches a hung / frozen / suspended app; the plan timeout
# is only the outer bound.
TIMEOUT_BASE_S = 180
TIMEOUT_PER_RESULT_S = 150
TIMEOUT_DEBUG_EXTRA_S = 240
TIMEOUT_CAP_S = 24 * 3600
DEFAULT_STALL_TIMEOUT_S = 900

# Android battery saver (2026-11-12, S23 One UI / Android 16): the phone turns it on by itself at 20 % battery and sets
# low_power=1 + low_power_sticky=1; `settings put global low_power 0` alone held 45 s (the sticky mode re-engages when
# the charger flaps ac/usb on a Mac USB-C port). Results measured with the saver on are invalid. This set held for a
# whole run (`cmd power set-mode 0` first). The original values (from before the FIRST session that turned it off) go to
# STATE_DIR. Since 2026-11-16 the driver never turns the saver back on by itself: at the end of a plan, on SIGTERM /
# Ctrl-C and on exceptions it stays off and the state file stays (journal `battery-saver` phase end, kept-off); a later
# session keeps the stored values and only re-disables when needed. `driver.py restore-battery-saver <target>`, or
# `run --restore-battery-saver` (last plan of a queue) / `smoke-all --restore-battery-saver`, restores them and deletes
# the state file.
BATTERY_SAVER_OFF = {
    "low_power": "0",
    "low_power_sticky": "0",
    "low_power_sticky_auto_disable_enabled": "1",
    "dc_suggestion_adaptive_protection": "0",
    "init_protection_to_adaptive": "0",
}
BATTERY_SAVER_POLL_S = 60  # mid-run `settings get global low_power` cadence (at most the wait loop's own poll)

# adapterId prefix -> npm package that must be linked for the adapter to be registered (used with `exclude`).
PACKAGE_OF_PREFIX = {
    "mediapipe": "bench-mediapipe-bridge",
    "runanywhere": "@runanywhere/core",
    "dummy": None,
}

_print_lock = threading.Lock()

# Cleanups that must run even when the driver is interrupted (Ctrl-C, SIGTERM, SIGHUP, normal exit): restoring
# stay_on_while_plugged_in on Android phones and logging that battery saver stays off (it is never restored there).
# Keyed so that a finished session can unregister its own entry.
_cleanups: dict[str, Callable[[], None]] = {}
_cleanup_lock = threading.Lock()


def register_cleanup(key: str, fn: Callable[[], None]) -> None:
    with _cleanup_lock:
        _cleanups[key] = fn


def unregister_cleanup(key: str) -> None:
    with _cleanup_lock:
        _cleanups.pop(key, None)


def run_cleanups() -> None:
    with _cleanup_lock:
        fns = list(_cleanups.items())
        _cleanups.clear()
    for key, fn in fns:
        try:
            fn()
        except Exception as e:  # noqa: BLE001 - best effort on the way out
            print(f"cleanup {key} failed: {e}", file=sys.stderr, flush=True)


# --------------------------------------------------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------------------------------------------------

def now_iso() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


def stamp() -> str:
    return dt.datetime.now().strftime("%Y-%m-%d-%H-%M-%S")


def say(msg: str, prefix: str = "") -> None:
    with _print_lock:
        print(f"[{dt.datetime.now().strftime('%H:%M:%S')}]{(' ' + prefix) if prefix else ''} {msg}", flush=True)


def expand(p: str) -> str:
    return os.path.expanduser(p)


def load_json(p: Path) -> Any:
    with open(p) as f:
        return json.load(f)


def _merge(base: dict, over: dict) -> dict:
    for k, v in over.items():
        base[k] = _merge(base[k], v) if isinstance(v, dict) and isinstance(base.get(k), dict) else v
    return base


def load_config(path: Path | None = None) -> dict:
    """devices.json, with devices.local.json (not in git: serials and UDIDs of the real phones) merged over it."""
    if path:
        return load_json(path)
    cfg = load_json(CONFIG_PATH)
    local = CONFIG_PATH.with_name("devices.local.json")
    return _merge(cfg, load_json(local)) if local.exists() else cfg


def load_manifest() -> dict:
    return load_json(MANIFEST_PATH)["models"]


BENCH_URL_DIR = re.compile(r"^bench://data/models/files/([^/]+)/")


def _model_dir_candidates(model_id: str, entry: dict | None, base: Path) -> list[tuple[str, Path]]:
    """Ordered (how, dir) guesses for the local folder of a manifest model: an explicit `localDir`, the folder of a
    `bench://data/models/files/<dir>/...` file URL (local exports), then the id itself."""
    out: list[tuple[str, Path]] = []
    e = entry or {}
    if e.get("localDir"):
        out.append(("manifest localDir", base / e["localDir"]))
    for f in e.get("files") or []:
        m = BENCH_URL_DIR.match(str(f.get("url", "")))
        if m:
            out.append(("manifest bench:// url", base / m.group(1)))
            break
    out.append(("model id", base / model_id))
    return out


def _has_manifest_files(d: Path, entry: dict) -> bool:
    files = entry.get("files") or []
    if not files or not d.is_dir():
        return False
    for f in files:
        p = d / f["name"]
        if not p.is_file() or (f.get("bytes") is not None and p.stat().st_size != int(f["bytes"])):
            return False
    return True


def resolve_model_dir(model_id: str, manifest: dict, root: Path | None = None) -> tuple[Path, str]:
    """Local folder holding a model's files (driver `seed`). The folder name usually equals the manifest id, but not
    always: `qwen3-1.7b-rne-xnnpack-8da4w` lives in `qwen3-1.7b-rne-xnnpack` (renamed id, same files). Order: the
    manifest's `localDir`, a `bench://data/models/files/<dir>/` URL, `files/<id>`; else the one folder under
    `files/` that holds every manifest file (name + bytes). Returns (dir, how). Raises DriverError when none fits."""
    base = root or MODELS_SRC
    entry = manifest.get(model_id)
    cands = _model_dir_candidates(model_id, entry, base)
    for how, d in cands:
        if d.is_dir():
            return d, how
    if entry and entry.get("files"):
        hits = [d for d in sorted(base.iterdir()) if d.is_dir() and _has_manifest_files(d, entry)] if base.is_dir() else []
        if len(hits) == 1:
            return hits[0], "manifest files (name + bytes)"
        if len(hits) > 1:
            raise DriverError(f"{model_id}: several local folders hold its files: {', '.join(h.name for h in hits)}; "
                              f"set `localDir` in manifest.json")
    raise DriverError(f"no local files for {model_id} in {base} (looked for {', '.join(d.name for _, d in cands)} "
                      f"and for a folder with its manifest files)")


def is_system_model(manifest: dict, model_id: str) -> bool:
    """System / bundled models have no files to seed (OS models, ML Kit bundled, Apple Vision...)."""
    m = manifest.get(model_id)
    if m is None:
        return False
    return m.get("backend") == "system" or not m.get("files")


def run(cmd: list[str], *, timeout: float | None = 120, check: bool = False, capture: bool = True,
        input_bytes: bytes | None = None, env: dict | None = None) -> subprocess.CompletedProcess:
    try:
        cp = subprocess.run(cmd, capture_output=capture, timeout=timeout, input=input_bytes, env=env)
    except subprocess.TimeoutExpired as e:
        raise DriverError(f"timeout after {timeout}s: {' '.join(map(str, cmd))[:300]}") from e
    if check and cp.returncode != 0:
        err = (cp.stderr or b"").decode(errors="replace")[-800:] if capture else ""
        raise DriverError(f"command failed ({cp.returncode}): {' '.join(map(str, cmd))[:300]}\n{err}")
    return cp


def out_text(cp: subprocess.CompletedProcess) -> str:
    return (cp.stdout or b"").decode(errors="replace")


class DriverError(Exception):
    pass


class PhoneLocked(DriverError):
    """The phone is locked and --allow-locked was not given (smoke-all stops that target's remaining blocks)."""


class BatterySaverOn(PhoneLocked):
    """Battery saver is still on after the driver tried to turn it off (smoke-all stops that target, like a lock)."""


def portable_paths(text: str) -> str:
    """Replace the local checkout and home directory in a log line, so the journals kept in git name no user."""
    return text.replace(str(REPO), "/path/to/on-device-ai-comparison").replace(str(Path.home()), "/Users/user")


class Journal:
    """driver-log.jsonl: every gate reading, wait, launch, death, pull. One file per driver invocation."""

    def __init__(self, path: Path | None):
        self.path = path
        self.lock = threading.Lock()
        if path:
            path.parent.mkdir(parents=True, exist_ok=True)

    def event(self, kind: str, **fields: Any) -> None:
        if not self.path:
            return
        rec = {"ts": now_iso(), "event": kind, **fields}
        with self.lock, open(self.path, "a") as f:
            f.write(portable_paths(json.dumps(rec, default=str)) + "\n")


NULL_JOURNAL = Journal(None)


# --------------------------------------------------------------------------------------------------------------------
# Metro (debug builds = Expo dev client; the JS comes from Metro, started per variant on its own port)
# --------------------------------------------------------------------------------------------------------------------

class MetroManager:
    def __init__(self, cfg: dict, log_dir: Path):
        self.cfg = cfg.get("metro", {})
        self.log_dir = log_dir
        self.procs: dict[int, subprocess.Popen] = {}
        self.port_keys: dict[tuple, int] = {}
        self.lock = threading.Lock()

    def port_for(self, variant: str, excl: list[str] | None = None) -> int:
        """Base port per variant; every other BENCH_EXCLUDE set of the same variant gets base + 100*k, so two targets
        whose binaries differ (S23 onnx = ORT build, iOS onnx = both) never share one Metro."""
        base = int(self.cfg.get("ports", {}).get(variant, 8081))
        key = (variant, tuple(excl or []))
        if key not in self.port_keys:
            k = sum(1 for (v, _) in self.port_keys if v == variant)
            self.port_keys[key] = base + 100 * k
        return self.port_keys[key]

    @staticmethod
    def _status(port: int) -> bool:
        try:
            with urllib.request.urlopen(f"http://localhost:{port}/status", timeout=3) as r:
                return b"packager-status:running" in r.read()
        except Exception:
            return False

    @staticmethod
    def served_config(port: int, platform: str) -> dict | None:
        """benchVariant / benchExcluded of the Expo config the running dev server hands to dev clients."""
        req = urllib.request.Request(f"http://localhost:{port}/", headers={"expo-platform": platform, "accept": "application/expo+json,application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                body = r.read().decode(errors="replace")
        except Exception:
            return None
        mv = re.search(r'"benchVariant"\s*:\s*"([^"]+)"', body)
        me = re.search(r'"benchExcluded"\s*:\s*(\[[^\]]*\])', body)
        if not mv:
            return None
        return {"variant": mv.group(1), "excluded": sorted(json.loads(me.group(1))) if me else []}

    def ensure(self, variant: str, env_extra: dict, platform: str, prefix: str = "") -> int:
        want_excl = sorted([p for p in str(env_extra.get("BENCH_EXCLUDE", "")).split(",") if p])
        with self.lock:
            port = self.port_for(variant, want_excl)
            if self._status(port):
                served = self.served_config(port, platform)
                if served and (served["variant"] != variant or served["excluded"] != want_excl):
                    if port in self.procs:
                        say(f"metro :{port} serves {served}, restarting for {variant} {want_excl}", prefix)
                        self._kill(port)
                    else:
                        raise DriverError(f"Metro on :{port} serves {served} but {variant} exclude={want_excl} is needed; stop it first")
                else:
                    return port
            node_bin = expand(self.cfg.get("nodeBin", ""))
            env = dict(os.environ)
            if node_bin:
                env["PATH"] = node_bin + os.pathsep + env.get("PATH", "")
            env.update({"BENCH_VARIANT": variant, "CI": "1", "EXPO_NO_TELEMETRY": "1"})
            env.pop("BENCH_EXCLUDE", None)
            env.update({k: str(v) for k, v in env_extra.items()})
            self.log_dir.mkdir(parents=True, exist_ok=True)
            logf = open(self.log_dir / f"metro-{variant}-{port}.log", "ab")
            say(f"starting Metro for {variant} on :{port} (env {env_extra or '{}'})", prefix)
            # variant.js only rewrites package.json autolinking (native); Metro needs BENCH_VARIANT/BENCH_EXCLUDE env only.
            p = subprocess.Popen(["npx", "expo", "start", "--dev-client", "--port", str(port)], cwd=RN_APP, env=env,
                                 stdout=logf, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True)
            self.procs[port] = p
            t0 = time.time()
            while time.time() - t0 < float(self.cfg.get("startTimeoutS", 120)):
                if p.poll() is not None:
                    raise DriverError(f"Metro exited early (code {p.returncode}); see {logf.name}")
                if self._status(port):
                    return port
                time.sleep(2)
            raise DriverError(f"Metro on :{port} did not come up; see {logf.name}")

    def _kill(self, port: int) -> None:
        p = self.procs.pop(port, None)
        if p and p.poll() is None:
            try:
                os.killpg(p.pid, signal.SIGTERM)
                p.wait(timeout=15)
            except Exception:
                try:
                    os.killpg(p.pid, signal.SIGKILL)
                except Exception:
                    pass

    def stop_all(self) -> None:
        for port in list(self.procs):
            self._kill(port)


# --------------------------------------------------------------------------------------------------------------------
# Data channels: one file-system view of <bench root> per app (paths are relative to the bench root)
# --------------------------------------------------------------------------------------------------------------------

class Channel:
    name = "?"
    root_desc = "?"
    can_remove = True  # False where the transport cannot delete on the device (devicectl app containers)

    def exists(self, rel: str) -> bool: raise NotImplementedError
    def listdir(self, rel: str) -> list[str]: raise NotImplementedError
    def walk_files(self, rel: str) -> dict[str, int]: raise NotImplementedError  # rel path -> size
    def push(self, local: Path, rel: str) -> None: raise NotImplementedError
    def pull_file(self, rel: str, local: Path) -> None: raise NotImplementedError
    def remove(self, rel: str) -> None: raise NotImplementedError
    def mkdirs(self, rel: str) -> None: raise NotImplementedError

    def read_text(self, rel: str) -> str | None:
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "f"
            try:
                self.pull_file(rel, p)
            except DriverError:
                return None
            return p.read_text(errors="replace") if p.exists() else None

    def pull_tree(self, rel: str, local_dir: Path) -> list[Path]:
        files = self.walk_files(rel)
        out = []
        for r in sorted(files):
            sub = r[len(rel):].lstrip("/") if r.startswith(rel) else os.path.basename(r)
            dst = local_dir / sub
            dst.parent.mkdir(parents=True, exist_ok=True)
            self.pull_file(r, dst)
            out.append(dst)
        return out

    def rel_of_device_path(self, device_path: str) -> str | None:
        """Maps an absolute on-device path the app wrote into a result (e.g. output.wavPath) to a bench-root rel path."""
        i = device_path.find("/bench/")
        return device_path[i + len("/bench/"):] if i >= 0 else None


class LocalChannel(Channel):
    """iOS simulator: the app data container is a plain directory on the Mac."""
    name = "simctl-container"

    def __init__(self, root: Path):
        self.root = root
        self.root_desc = str(root)

    def _p(self, rel: str) -> Path:
        return self.root / rel if rel else self.root

    def exists(self, rel): return self._p(rel).exists()
    def listdir(self, rel): return sorted(os.listdir(self._p(rel))) if self._p(rel).is_dir() else []

    def walk_files(self, rel):
        base = self._p(rel)
        out = {}
        if base.is_file():
            return {rel: base.stat().st_size}
        for dp, _, fns in os.walk(base):
            for fn in fns:
                p = Path(dp) / fn
                out[str(p.relative_to(self.root))] = p.stat().st_size
        return out

    def push(self, local, rel):
        d = self._p(rel)
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(local, d)

    def pull_file(self, rel, local):
        if not self._p(rel).exists():
            raise DriverError(f"missing {rel}")
        local.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(self._p(rel), local)

    def remove(self, rel):
        p = self._p(rel)
        if p.is_dir():
            shutil.rmtree(p)
        elif p.exists():
            p.unlink()

    def mkdirs(self, rel): self._p(rel).mkdir(parents=True, exist_ok=True)


class AdbChannelBase(Channel):
    def __init__(self, target: "AndroidTarget", pkg: str):
        self.t = target
        self.pkg = pkg


class AndroidExternalChannel(AdbChannelBase):
    """App-specific external files dir: adb shell can read/write it on any build (debuggable or not), Android 11+."""
    name = "android-external"

    def __init__(self, target, pkg):
        super().__init__(target, pkg)
        self.root = f"/storage/emulated/0/Android/data/{pkg}/files/bench"
        self.root_desc = self.root

    def _p(self, rel): return f"{self.root}/{rel}" if rel else self.root

    def exists(self, rel): return self.t.sh(f"[ -e {shlex.quote(self._p(rel))} ] && echo yes").strip() == "yes"

    def listdir(self, rel):
        o = self.t.sh(f"ls -1 {shlex.quote(self._p(rel))} 2>/dev/null")
        return [x for x in o.splitlines() if x.strip()]

    def walk_files(self, rel):
        o = self.t.sh(f"find {shlex.quote(self._p(rel))} -type f -exec stat -c '%s %n' {{}} + 2>/dev/null")
        out = {}
        for line in o.splitlines():
            m = re.match(r"(\d+) (.+)$", line.strip())
            if m and m.group(2).startswith(self.root + "/"):
                out[m.group(2)[len(self.root) + 1:]] = int(m.group(1))
        return out

    def push(self, local, rel):
        self.mkdirs(os.path.dirname(rel))
        self.t.adb("push", str(local), self._p(rel), timeout=3600, check=True)

    def pull_file(self, rel, local):
        local.parent.mkdir(parents=True, exist_ok=True)
        cp = self.t.adb("pull", self._p(rel), str(local), timeout=3600)
        if cp.returncode != 0:
            raise DriverError(f"adb pull {rel}: {(cp.stderr or b'').decode(errors='replace')[-300:]}")

    def remove(self, rel): self.t.sh(f"rm -rf {shlex.quote(self._p(rel))}")
    def mkdirs(self, rel): self.t.sh(f"mkdir -p {shlex.quote(self._p(rel))}")


class AndroidRunAsChannel(AdbChannelBase):
    """Internal <filesDir>/bench through `run-as` (debuggable APKs only)."""
    name = "android-run-as"

    def __init__(self, target, pkg):
        super().__init__(target, pkg)
        self.root = "files/bench"
        self.root_desc = f"/data/data/{pkg}/files/bench (run-as)"

    def _p(self, rel): return f"{self.root}/{rel}" if rel else self.root
    def _ra(self, cmd: str) -> str: return self.t.sh(f"run-as {self.pkg} sh -c {shlex.quote(cmd)}")

    def exists(self, rel): return self._ra(f"[ -e {shlex.quote(self._p(rel))} ] && echo yes").strip() == "yes"

    def listdir(self, rel):
        return [x for x in self._ra(f"ls -1 {shlex.quote(self._p(rel))} 2>/dev/null").splitlines() if x.strip()]

    def walk_files(self, rel):
        o = self._ra(f"find {shlex.quote(self._p(rel))} -type f -exec stat -c '%s %n' {{}} + 2>/dev/null")
        out = {}
        for line in o.splitlines():
            m = re.match(r"(\d+) (.+)$", line.strip())
            if m and m.group(2).startswith(self.root + "/"):
                out[m.group(2)[len(self.root) + 1:]] = int(m.group(1))
        return out

    def push(self, local, rel):
        tmp = f"/data/local/tmp/c7-{os.getpid()}-{local.name}"
        self.t.adb("push", str(local), tmp, timeout=3600, check=True)
        try:
            d = os.path.dirname(self._p(rel))
            self._ra(f"mkdir -p {shlex.quote(d)} && cp {shlex.quote(tmp)} {shlex.quote(self._p(rel))}")
        finally:
            self.t.sh(f"rm -f {shlex.quote(tmp)}")

    def pull_file(self, rel, local):
        cp = self.t.adb("exec-out", f"run-as {self.pkg} cat {shlex.quote(self._p(rel))}", timeout=3600)
        if cp.returncode != 0:
            raise DriverError(f"run-as cat {rel} failed")
        local.parent.mkdir(parents=True, exist_ok=True)
        local.write_bytes(cp.stdout)

    def remove(self, rel): self._ra(f"rm -rf {shlex.quote(self._p(rel))}")
    def mkdirs(self, rel): self._ra(f"mkdir -p {shlex.quote(self._p(rel))}")


class IosDeviceChannel(Channel):
    """Physical iPhone: `xcrun devicectl device copy to/from --domain-type appDataContainer`, root Documents/bench."""
    name = "devicectl-appDataContainer"

    def __init__(self, target: "IosDeviceTarget", bundle: str):
        self.t = target
        self.bundle = bundle
        self.root = "Documents/bench"
        self.root_desc = f"{bundle}:{self.root}"
        self._cache: dict[str, dict] | None = None

    def _p(self, rel): return f"{self.root}/{rel}" if rel else self.root

    def _list(self, rel: str) -> list[dict]:
        res = self.t.devicectl_json(["device", "info", "files", "--domain-type", "appDataContainer",
                                     "--domain-identifier", self.bundle, "--subdirectory", self._p(rel)], check=False)
        return (res or {}).get("files", []) if res else []

    def exists(self, rel):
        parent, base = os.path.split(rel)
        return any(f["relativePath"] == base for f in self._list(parent)) if base else True

    def listdir(self, rel):
        return sorted(f["relativePath"] for f in self._list(rel) if "/" not in f["relativePath"])

    def walk_files(self, rel):
        return {f"{rel}/{f['relativePath']}" if rel else f["relativePath"]: int(f["metadata"].get("size", 0))
                for f in self._list(rel) if not f["resources"].get("isDirectory")}

    def push(self, local, rel):
        self.t.devicectl(["device", "copy", "to", "--domain-type", "appDataContainer", "--domain-identifier", self.bundle,
                          "--source", str(local), "--destination", self._p(rel)], timeout=3600, check=True)

    def pull_file(self, rel, local):
        local.parent.mkdir(parents=True, exist_ok=True)
        cp = self.t.devicectl(["device", "copy", "from", "--domain-type", "appDataContainer", "--domain-identifier",
                               self.bundle, "--source", self._p(rel), "--destination", str(local)], timeout=3600)
        if cp.returncode != 0 or not local.exists():
            raise DriverError(f"devicectl copy from {rel} failed")

    can_remove = False

    def remove(self, rel):
        # devicectl has no delete for app containers; fresh planIds make this unnecessary.
        pass

    def mkdirs(self, rel):
        pass  # devicectl copy to creates parents


# --------------------------------------------------------------------------------------------------------------------
# Targets
# --------------------------------------------------------------------------------------------------------------------

class Launch:
    """Handles of one launched app process. `stop` ends log capture; `kill` terminates the app itself (stall watchdog,
    timeout); `diagnose` returns a short reason string for a stall when the platform can tell (Samsung freezer)."""

    def __init__(self, alive: Callable[[], bool], stop: Callable[[], None], foreground: Callable[[], bool | None] = lambda: None,
                 kill: Callable[[], None] = lambda: None, diagnose: Callable[[], str | None] = lambda: None):
        self.alive = alive
        self.stop = stop
        self.foreground = foreground
        self.kill = kill
        self.diagnose = diagnose


LOCKED_HELP = {
    "android": "Unlock the phone by hand (wake it, enter the PIN) right before the run; the driver then keeps the screen "
               "on while plugged in (svc power stayon true: AC, USB and wireless; the S23 reports a Mac USB-C port as AC), so it does not lock again. With the keyguard up, Samsung's "
               "freezer (FreecessController) freezes the app about 60 s after launch and expo-ai throws ERR_APP_BACKGROUND. "
               "To run anyway pass --allow-locked.",
    "ios": "Unlock the iPhone by hand and set Settings > Display & Brightness > Auto-Lock to Never for the session (the app "
           "also holds the idle timer off while a plan runs, binaries built after 2026-11-10). A locked or auto-locked "
           "iPhone suspends the app. To run anyway pass --allow-locked.",
}


class Target:
    platform = "?"

    def __init__(self, name: str, cfg: dict, root_cfg: dict, metro: MetroManager | None):
        self.name = name
        self.cfg = cfg
        self.root_cfg = root_cfg
        self.kind = cfg.get("kind", "device")
        self.metro = metro
        self.prefix = f"[{name}]"
        self.session_journal: Journal = NULL_JOURNAL  # set by run / smoke-all; end-of-session events go here

    def vcfg(self, variant: str) -> dict:
        return (self.cfg.get("variants") or {}).get(variant, {})

    def app_id(self, variant: str) -> str:
        raise NotImplementedError

    def scheme(self, variant: str) -> str:
        return f"bench-{variant}"

    def say(self, msg: str) -> None:
        say(msg, self.prefix)

    # interface
    def connected(self) -> bool: raise NotImplementedError
    def installed(self) -> dict[str, dict]: raise NotImplementedError
    def readings(self) -> dict: return {}
    def channel(self, variant: str, create: bool = False) -> Channel: raise NotImplementedError
    def install(self, variant: str, artifact: Path) -> None: raise NotImplementedError
    def launch(self, variant: str, log_path: Path, info: dict) -> Launch: raise NotImplementedError
    def after_runs(self, restore_battery_saver: bool = False) -> None: pass

    def check_battery_saver(self, journal: Journal, keep: bool = False, **ctx: Any) -> dict | None:
        """Mid-run battery saver poll (Android); returns an incident dict when the saver came on. Default: cannot tell."""
        return None

    def locked(self) -> bool | None:
        """True when the device is locked (after trying to wake it), None when the platform cannot tell."""
        return None

    def ensure_unlocked(self, journal: Journal, allow_locked: bool = False) -> None:
        """Refuses (DriverError) to start a plan on a locked phone unless allow_locked: a locked phone freezes (Samsung)
        or suspends (iOS) the app, and the plan stalls."""
        if self.kind != "device":
            return
        lk = self.locked()
        if not lk:
            return
        journal.event("locked", target=self.name, allowLocked=allow_locked)
        if allow_locked:
            self.say("WARNING: the phone is LOCKED; continuing because of --allow-locked (results are not representative)")
            return
        raise PhoneLocked(f"{self.name} is locked. {LOCKED_HELP.get(self.platform, '')}")

    def prepare_for_run(self, journal: Journal, allow_locked: bool = False, keep_battery_saver: bool = False) -> None:
        self.ensure_unlocked(journal, allow_locked)


class AndroidTarget(Target):
    platform = "android"

    def __init__(self, name, cfg, root_cfg, metro):
        super().__init__(name, cfg, root_cfg, metro)
        self.serial = cfg["serial"]
        sdk = expand(root_cfg.get("androidSdk", "~/Library/Android/sdk"))
        cand = Path(sdk) / "platform-tools" / "adb"
        self.adb_bin = str(cand) if cand.exists() else (shutil.which("adb") or "adb")
        self._stayon_prev: str | None = None
        self._saver_prev: dict[str, str] | None = None
        self._saver_end_logged = False

    def app_id(self, variant):
        return self.vcfg(variant).get("appId") or f"com.swmansion.bench.{'nativeapp' if variant == 'native' else variant}"

    def adb(self, *args: str, timeout: float = 120, check: bool = False) -> subprocess.CompletedProcess:
        return run([self.adb_bin, "-s", self.serial, *args], timeout=timeout, check=check)

    def sh(self, cmd: str, timeout: float = 120) -> str:
        return out_text(self.adb("shell", cmd, timeout=timeout))

    def connected(self):
        cp = run([self.adb_bin, "-s", self.serial, "get-state"], timeout=10)
        return out_text(cp).strip() == "device"

    def _pkg_info(self, pkg: str) -> dict | None:
        o = self.sh(f"dumpsys package {pkg}", timeout=60)
        if f"Package [{pkg}]" not in o:
            return None
        flags = re.search(r"pkgFlags=\[([^\]]*)\]", o) or re.search(r"\bflags=\[([^\]]*)\]", o)
        ver = re.search(r"versionName=(\S+)", o)
        upd = re.search(r"lastUpdateTime=([^\n]+)", o)
        return {"debuggable": bool(flags and "DEBUGGABLE" in flags.group(1)), "versionName": ver.group(1) if ver else None,
                "lastUpdateTime": upd.group(1).strip() if upd else None}

    def installed(self):
        pk = set(re.findall(r"package:(\S+)", self.sh("pm list packages --user 0 com.swmansion.bench")))
        out = {}
        for v in VARIANTS:
            pkg = self.app_id(v)
            if pkg in pk:
                info = self._pkg_info(pkg) or {}
                ch = self.channel(v)
                out[v] = {"appId": pkg, "build": "debug" if info.get("debuggable") else "release", **info,
                          "channel": ch.name, "benchRoot": ch.root_desc}
        return out

    def readings(self):
        r: dict[str, Any] = {}
        b = self.sh("dumpsys battery")
        m = re.search(r"^\s*temperature:\s*(-?\d+)", b, re.M)
        if m:
            r["batteryC"] = int(m.group(1)) / 10.0
        m = re.search(r"^\s*level:\s*(\d+)", b, re.M)
        if m:
            r["batteryLevel"] = int(m.group(1))
        t = self.sh("dumpsys thermalservice")
        m = re.search(r"Thermal Status:\s*(\d+)", t)
        if m:
            r["thermalStatus"] = int(m.group(1))
        # hottest current skin / cpu temperature if listed (HAL "Current temperatures from HAL")
        temps = re.findall(r"Temperature\{mValue=([\d.]+), mType=(\d+), mName=([^,]+), mStatus=(\d+)\}", t.split("Current temperatures from HAL")[-1]) if "Current temperatures from HAL" in t else []
        if temps:
            r["halTemps"] = {name: float(val) for val, typ, name, st in temps[:12]}
        w = self.sh("dumpsys window | grep -E 'mDreamingLockscreen|isKeyguardShowing|mShowingDream'")
        r["keyguard"] = bool(re.search(r"isKeyguardShowing=true|mDreamingLockscreen=true", w))
        p = self.sh("dumpsys power | grep -E 'mWakefulness='")
        m = re.search(r"mWakefulness=(\w+)", p)
        r["wakefulness"] = m.group(1) if m else None
        df = self.sh("df -k /data | tail -1").split()
        if len(df) >= 4 and df[3].isdigit():
            r["dataFreeGb"] = round(int(df[3]) / 1024 / 1024, 2)
        return r

    def channel(self, variant, create=False):
        pkg = self.app_id(variant)
        ext = AndroidExternalChannel(self, pkg)
        files_dir = ext.root.rsplit("/", 1)[0]
        if ext.exists(""):
            return ext
        info = self._pkg_info(pkg)
        if info and info.get("debuggable"):
            return AndroidRunAsChannel(self, pkg)
        if create:
            # Release APK: external dir is the only channel. The app creates files/ on first start (getExternalFilesDir);
            # if it never ran, mkdir works too (the FUSE layer assigns it to the package).
            self.sh(f"mkdir -p {shlex.quote(ext.root)}")
            if not ext.exists(""):
                raise DriverError(f"cannot create {ext.root} (Android < 11 or no external storage?)")
            self.say(f"created external bench root {ext.root} (files dir {files_dir})")
        return ext

    def install(self, variant, artifact):
        pkg = self.app_id(variant)
        self.say(f"adb install -r {artifact.name} -> {pkg}")
        cp = self.adb("install", "-r", str(artifact), timeout=1800)
        o = out_text(cp) + (cp.stderr or b"").decode(errors="replace")
        if cp.returncode != 0 or "Success" not in o:
            hint = " (signature differs from the installed APK: uninstall first, which DELETES its internal data)" if "INSTALL_FAILED_UPDATE_INCOMPATIBLE" in o else ""
            raise DriverError(f"install failed{hint}: {o.strip()[-500:]}")
        info = self._pkg_info(pkg) or {}
        if not info.get("debuggable"):
            self.channel(variant, create=True)

    def _keyguard_up(self) -> bool:
        w = self.sh("dumpsys window | grep -E 'mDreamingLockscreen|isKeyguardShowing|mShowingDream'")
        return bool(re.search(r"isKeyguardShowing=true|mDreamingLockscreen=true", w))

    def locked(self):
        """Wake the screen and try `wm dismiss-keyguard` (works for swipe / no lock); True if the keyguard stays up."""
        self.sh("input keyevent KEYCODE_WAKEUP")
        if not self._keyguard_up():
            return False
        self.sh("wm dismiss-keyguard")
        time.sleep(1.5)
        return self._keyguard_up()

    def _stayon_state(self) -> Path:
        return STATE_DIR / f"stayon-{self.serial}.txt"

    def _saver_state(self) -> Path:
        return STATE_DIR / f"battery-saver-{self.serial}.json"

    def battery_saver_on(self, full: bool = True) -> bool:
        """`settings get global low_power` == 1; with full, also `dumpsys power` "Battery saver is currently ON"."""
        if self.sh("settings get global low_power", timeout=20).strip() == "1":
            return True
        if not full:
            return False
        o = self.sh("dumpsys power | grep 'Battery saver is currently'", timeout=30)
        return bool(re.search(r"Battery saver is currently\W*on\b", o, re.I))

    def _saver_values(self) -> dict[str, str]:
        return {k: self.sh(f"settings get global {k}", timeout=20).strip() or "null" for k in BATTERY_SAVER_OFF}

    def _saver_saved(self) -> dict[str, str] | None:
        """The original values stored in STATE_DIR by the first session that turned the saver off (None: no file)."""
        st = self._saver_state()
        if not st.exists():
            return None
        try:
            saved = json.loads(st.read_text())
        except Exception:
            return None
        return saved if isinstance(saved, dict) and saved else None

    def disable_battery_saver(self) -> dict[str, str]:
        """Saves the original values (STATE_DIR; values stored by an earlier session win and are never overwritten),
        turns the saver off. Returns the values read before the change. Nothing turns the saver back on except
        restore_battery_saver (`restore-battery-saver`, `--restore-battery-saver`)."""
        cur = self._saver_values()
        if self._saver_prev is None:
            saved = self._saver_saved()
            self._saver_prev = saved or cur
            if saved:
                self.say(f"battery saver settings: keeping the original values stored by an earlier session in "
                         f"{self._saver_state()} (restore with `driver.py restore-battery-saver {self.name}`)")
            else:
                st = self._saver_state()
                st.parent.mkdir(parents=True, exist_ok=True)
                st.write_text(json.dumps(self._saver_prev))
            register_cleanup(f"battery-saver-{self.serial}", self.battery_saver_end)
        self.sh("cmd power set-mode 0", timeout=20)
        for k, v in BATTERY_SAVER_OFF.items():
            self.sh(f"settings put global {k} {v}", timeout=20)
        return cur

    def restore_battery_saver(self) -> dict[str, str] | None:
        """Writes back the original values (this session's or the state file's), `cmd power set-mode 1` when low_power
        was 1, deletes the state file. Returns the restored values, None when there was nothing to restore."""
        prev = self._saver_prev or self._saver_saved()
        self._saver_prev = None
        if prev is None:
            unregister_cleanup(f"battery-saver-{self.serial}")
            return None
        for k, v in prev.items():
            self.sh(f"settings delete global {k}" if v == "null" else f"settings put global {k} {shlex.quote(v)}", timeout=20)
        if prev.get("low_power") == "1":
            self.sh("cmd power set-mode 1", timeout=20)
        try:
            self._saver_state().unlink()
        except FileNotFoundError:
            pass
        unregister_cleanup(f"battery-saver-{self.serial}")
        return prev

    def battery_saver_end(self, restore: bool = False) -> None:
        """End of a plan / session (also the SIGTERM / Ctrl-C cleanup): by default the saver stays OFF and the state
        file stays (journal `battery-saver` phase end, action kept-off, once per session, when the saver was turned off
        by this or an earlier session); with restore, the original values are written back (action restored)."""
        if self.kind != "device":
            return
        if restore and not self.connected():
            self.say("battery saver: not restored, the phone is not connected (use `driver.py restore-battery-saver`)")
            restore = False
        if restore:
            prev = self.restore_battery_saver()
            if prev is not None:
                self.session_journal.event("battery-saver", target=self.name, phase="end", action="restored", restored=prev)
                self.say(f"battery saver settings restored ({prev})")
            return
        unregister_cleanup(f"battery-saver-{self.serial}")
        saved = self._saver_saved()
        if saved is None or self._saver_end_logged:
            return
        self._saver_end_logged = True
        self.session_journal.event("battery-saver", target=self.name, phase="end", action="kept-off", original=saved,
                                  stateFile=str(self._saver_state()))
        self.say(f"battery saver settings not restored, the saver stays off (original values {saved} kept in "
                 f"{self._saver_state()}; restore with `driver.py restore-battery-saver {self.name}`)")

    def ensure_battery_saver_off(self, journal: Journal, keep: bool = False) -> None:
        """Battery saver on at plan start: turn it off (logged with the previous values) and refuse (BatterySaverOn)
        when it is still on; with keep, only warn. A state file left by an earlier session is NOT restored: the saver
        is only verified off (and turned off again, keeping the stored original values)."""
        if self.kind == "device" and self._saver_prev is None and not self._saver_end_logged and self._saver_saved():
            register_cleanup(f"battery-saver-{self.serial}", self.battery_saver_end)
        if self.kind != "device" or not self.battery_saver_on():
            return
        if keep:
            journal.event("battery-saver", target=self.name, phase="start", action="kept", keepBatterySaver=True)
            self.say("WARNING: battery saver is ON; continuing because of --keep-battery-saver (results are not representative)")
            return
        prev = self.disable_battery_saver()
        still = self.battery_saver_on()
        journal.event("battery-saver", target=self.name, phase="start", action="disabled", previous=prev, stillOn=still)
        self.say(f"battery saver was ON ({prev}); turned it off" + ("; STILL ON" if still else ""))
        if still:
            raise BatterySaverOn(f"{self.name}: battery saver is still on after `cmd power set-mode 0` and the settings "
                                 f"{', '.join(f'{k}={v}' for k, v in BATTERY_SAVER_OFF.items())}. Turn it off by hand "
                                 f"(Settings > Battery > Power saving) and charge the phone above 20 %, or pass "
                                 f"--keep-battery-saver (results measured with the saver on are invalid).")

    def check_battery_saver(self, journal, keep=False, **ctx):
        if keep or self.kind != "device" or not self.battery_saver_on(full=False):
            return None
        prev = self.disable_battery_saver()
        still = self.battery_saver_on(full=False)
        inc = {"ts": now_iso(), **ctx, "previous": prev, "stillOn": still}
        journal.event("battery-saver", target=self.name, phase="mid-run", action="disabled", **inc)
        self.say(f"WARNING: battery saver came ON mid-run at {ctx.get('results')} result(s); turned it off"
                 + (" (STILL ON)" if still else ""))
        return inc

    def prepare_for_run(self, journal, allow_locked=False, keep_battery_saver=False):
        """Keep the screen on while plugged in, wake it, refuse a locked phone (Samsung freezer, expo-ai
        ERR_APP_BACKGROUND, B11 e). The previous stay_on value is written to STATE_DIR first, so a driver that was
        killed (no finally) still restores the user's value on its next session; Ctrl-C / SIGTERM / SIGHUP / exit run
        the registered cleanup."""
        if self.kind == "device":
            if self._stayon_prev is None:
                st = self._stayon_state()
                saved = st.read_text().strip() if st.exists() else ""
                cur = self.sh("settings get global stay_on_while_plugged_in").strip() or "0"
                self._stayon_prev = saved or cur
                if saved:
                    self.say(f"stay_on_while_plugged_in: restoring {saved} at the end (left by an earlier driver that was killed)")
                st.parent.mkdir(parents=True, exist_ok=True)
                st.write_text(self._stayon_prev)
                register_cleanup(f"stayon-{self.serial}", self.after_runs)
                self.sh("svc power stayon true")
        super().prepare_for_run(journal, allow_locked)
        if journal is not NULL_JOURNAL:
            self.session_journal = journal
        self.ensure_battery_saver_off(journal, keep_battery_saver)

    def after_runs(self, restore_battery_saver=False):
        if self._stayon_prev is not None:
            prev, self._stayon_prev = self._stayon_prev, None
            self.sh(f"settings put global stay_on_while_plugged_in {shlex.quote(prev)}", timeout=20)
            try:
                self._stayon_state().unlink()
            except FileNotFoundError:
                pass
            unregister_cleanup(f"stayon-{self.serial}")
        self.battery_saver_end(restore=restore_battery_saver)

    def _launcher_activity(self, pkg: str) -> str | None:
        o = self.sh(f"cmd package resolve-activity --brief -c android.intent.category.LAUNCHER {pkg}")
        lines = [x.strip() for x in o.splitlines() if "/" in x]
        return lines[-1] if lines else None

    def foreground_pkg(self) -> str | None:
        o = self.sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'")
        m = re.search(r"u0 ([\w.]+)/", o)
        return m.group(1) if m else None

    def launch(self, variant, log_path, info):
        pkg = self.app_id(variant)
        self.adb("shell", "am", "force-stop", pkg)
        self.adb("logcat", "-c")
        if info.get("build") == "debug":
            if not self.metro:
                raise DriverError("debug build needs Metro")
            port = self.metro.ensure(variant, self.vcfg(variant).get("metroEnv", {}), "android", self.prefix)
            self.adb("reverse", f"tcp:{port}", f"tcp:{port}", check=True)
            url = f"{self.scheme(variant)}://expo-development-client/?url=http%3A%2F%2Flocalhost%3A{port}"
            self.adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", shlex.quote(url), pkg, check=True)
        else:
            act = self._launcher_activity(pkg)
            if act:
                self.adb("shell", "am", "start", "-n", act, check=True)
            else:
                self.adb("shell", "monkey", "-p", pkg, "-c", "android.intent.category.LAUNCHER", "1")

        def alive():
            return bool(self.sh(f"pidof {pkg}").strip())

        def stop():
            log_path.parent.mkdir(parents=True, exist_ok=True)
            cp = self.adb("logcat", "-d", timeout=120)
            # Only the lines of the bench app are kept (logfilter.py): a full dump carries every other app's lines,
            # personal data included. BENCH_LOGCAT_RAW=1 keeps the dump as it is, for diagnosis; do not commit those.
            raw = cp.stdout or b""
            log_path.write_bytes(raw if os.environ.get("BENCH_LOGCAT_RAW") == "1" else logfilter.filter_bytes(raw))

        def fg():
            return self.foreground_pkg() == pkg

        def kill():
            self.adb("shell", "am", "force-stop", pkg, timeout=30)

        return Launch(alive, stop, fg, kill, lambda: self.freezer_note(pkg))

    def death_note(self, variant) -> str | None:
        """Why the app process ended, from Android's ApplicationExitInfo (`dumpsys activity exit-info`): the newest
        record of the package, e.g. reason LOW_MEMORY (killed by lmkd), CRASH_NATIVE, SIGNALED, ANR. None if unknown."""
        pkg = self.app_id(variant)
        o = out_text(self.adb("shell", "dumpsys", "activity", "exit-info", pkg, timeout=60))
        m = re.search(r"ApplicationExitInfo #0:(.*?)(?:ApplicationExitInfo #1:|\Z)", o, re.S)
        if not m:
            return None
        rec = m.group(1)

        def field(name):
            f = re.search(rf"\b{name}=([^\n]*?)(?=\s+\w+=|\n|$)", rec)
            return f.group(1).strip() if f else None

        parts = [f"{k}={v}" for k, v in (("reason", field("reason")), ("subreason", field("subreason")),
                                         ("importance", field("importance")), ("pss", field("pss")),
                                         ("rss", field("rss")), ("description", field("description"))) if v and v != "null"]
        return ("Android exit info: " + ", ".join(parts)) if parts else None

    def freezer_note(self, pkg: str) -> str | None:
        """Samsung freezer: FreecessController lines for this package (or its uid) since the launch (`logcat -c`)."""
        m = re.search(r"uid:(\d+)", self.sh(f"pm list packages -U {pkg}"))
        uid = m.group(1) if m else None
        o = out_text(self.adb("logcat", "-d", "-s", "FreecessController", timeout=60))
        hits = [l for l in o.splitlines() if (pkg in l or (uid and re.search(rf"\b{uid}\b", l)))
                and re.search(r"\bFZ\b|freez", l, re.I)]
        if not hits:
            return None
        return f"Samsung freezer (FreecessController) froze {pkg}: {len(hits)} line(s), last: {hits[-1].strip()[:200]}"


class IosDeviceTarget(Target):
    platform = "ios"

    def __init__(self, name, cfg, root_cfg, metro):
        super().__init__(name, cfg, root_cfg, metro)
        self.udid = cfg["udid"]

    def app_id(self, variant):
        return self.vcfg(variant).get("appId") or f"com.swmansion.bench.{variant}"

    def devicectl(self, args: list[str], timeout: float = 180, check: bool = False) -> subprocess.CompletedProcess:
        a = [*args, "--device", self.udid] if args[:1] == ["device"] else list(args)
        return run(["xcrun", "devicectl", *a], timeout=timeout, check=check)

    def devicectl_json(self, args: list[str], timeout: float = 180, check: bool = True) -> dict | None:
        with tempfile.TemporaryDirectory() as td:
            jp = Path(td) / "o.json"
            cp = self.devicectl([*args, "--json-output", str(jp)], timeout=timeout)
            if not jp.exists():
                if check:
                    raise DriverError(f"devicectl {' '.join(args[:3])}: {(cp.stderr or b'').decode(errors='replace')[-300:]}")
                return None
            d = json.loads(jp.read_text())
            if cp.returncode != 0 and check:
                raise DriverError(f"devicectl {' '.join(args[:3])} failed: {json.dumps(d.get('error', {}))[:400]}")
            return d.get("result")

    def connected(self):
        with tempfile.TemporaryDirectory() as td:
            jp = Path(td) / "o.json"
            run(["xcrun", "devicectl", "list", "devices", "--json-output", str(jp)], timeout=60)
            if not jp.exists():
                return False
            for d in json.loads(jp.read_text()).get("result", {}).get("devices", []):
                if d.get("hardwareProperties", {}).get("udid") == self.udid:
                    cp = d.get("connectionProperties", {})
                    return cp.get("tunnelState") in ("connected", "connecting") or cp.get("pairingState") == "paired" and cp.get("transportType") == "wired"
        return False

    def installed(self):
        res = self.devicectl_json(["device", "info", "apps"], check=False) or {}
        ids = {a.get("bundleIdentifier"): a for a in res.get("apps", [])}
        out = {}
        for v in VARIANTS:
            b = self.app_id(v)
            if b in ids:
                a = ids[b]
                out[v] = {"appId": b, "name": a.get("name"), "build": "release", "version": a.get("version"),
                          "channel": IosDeviceChannel.name, "benchRoot": f"{b}:Documents/bench"}
        return out

    def channel(self, variant, create=False):
        return IosDeviceChannel(self, self.app_id(variant))

    def locked(self):
        """`devicectl device info lockState`: passcodeRequired = the device is locked right now."""
        res = self.devicectl_json(["device", "info", "lockState"], timeout=60, check=False)
        if not res or "passcodeRequired" not in res:
            return None
        return bool(res["passcodeRequired"])

    def app_pids(self, bundle: str) -> list[int]:
        """PIDs of the app's processes: `device info apps` gives the .app URL, `device info processes` the executables."""
        apps = (self.devicectl_json(["device", "info", "apps"], check=False) or {}).get("apps", [])
        url = next((a.get("url") for a in apps if a.get("bundleIdentifier") == bundle), None)
        if not url:
            return []
        procs = (self.devicectl_json(["device", "info", "processes"], check=False) or {}).get("runningProcesses", [])
        return [int(x["processIdentifier"]) for x in procs if str(x.get("executable", "")).startswith(url)]

    def terminate_app(self, bundle: str) -> None:
        for pid in self.app_pids(bundle):
            self.devicectl(["device", "process", "terminate", "--pid", str(pid), "--kill"], timeout=60)

    def install(self, variant, artifact):
        self.say(f"devicectl install {artifact}")
        self.devicectl(["device", "install", "app", str(artifact)], timeout=1800, check=True)

    def launch(self, variant, log_path, info):
        b = self.app_id(variant)
        log_path.parent.mkdir(parents=True, exist_ok=True)
        logf = open(log_path, "wb")
        # --console keeps devicectl attached until the app exits: stdout/stderr of the app go to the log, exit = death.
        p = subprocess.Popen(["xcrun", "devicectl", "device", "process", "launch", "--device", self.udid,
                              "--terminate-existing", "--console", b], stdout=logf, stderr=subprocess.STDOUT,
                             stdin=subprocess.DEVNULL, start_new_session=True)

        def stop():
            if p.poll() is None:
                try:
                    os.killpg(p.pid, signal.SIGINT)
                    p.wait(timeout=10)
                except Exception:
                    try:
                        os.killpg(p.pid, signal.SIGKILL)
                    except Exception:
                        pass
            logf.close()

        def kill():
            # devicectl --console forwards catchable signals to the app, but a suspended app may not act on them:
            # also SIGKILL it by pid.
            if p.poll() is None:
                try:
                    os.killpg(p.pid, signal.SIGTERM)
                    p.wait(timeout=15)
                except Exception:
                    pass
            self.terminate_app(b)

        return Launch(lambda: p.poll() is None, stop, kill=kill)


class IosSimTarget(Target):
    platform = "ios"

    def __init__(self, name, cfg, root_cfg, metro):
        super().__init__(name, cfg, root_cfg, metro)
        self.udid = cfg["udid"]

    def app_id(self, variant):
        return self.vcfg(variant).get("appId") or f"com.swmansion.bench.{variant}"

    def simctl(self, *args, timeout=120, check=False):
        return run(["xcrun", "simctl", *args], timeout=timeout, check=check)

    def connected(self):
        o = out_text(self.simctl("list", "devices", "booted"))
        return self.udid in o

    def _container(self, bundle, kind="data") -> Path | None:
        cp = self.simctl("get_app_container", self.udid, bundle, kind)
        p = out_text(cp).strip()
        return Path(p) if cp.returncode == 0 and p else None

    def installed(self):
        out = {}
        for v in VARIANTS:
            b = self.app_id(v)
            app = self._container(b, "app")
            if app:
                embedded = (app / "main.jsbundle").exists()
                out[v] = {"appId": b, "build": "release" if embedded else "debug", "channel": LocalChannel.name,
                          "benchRoot": str((self._container(b) or Path("?")) / "Documents" / "bench")}
        return out

    def channel(self, variant, create=False):
        d = self._container(self.app_id(variant))
        if not d:
            raise DriverError(f"{self.app_id(variant)} not installed on {self.name}")
        return LocalChannel(d / "Documents" / "bench")

    def install(self, variant, artifact):
        self.simctl("install", self.udid, str(artifact), timeout=600, check=True)

    def _pid(self, bundle) -> str | None:
        o = out_text(self.simctl("spawn", self.udid, "launchctl", "list"))
        for line in o.splitlines():
            if f"UIKitApplication:{bundle}[" in line:
                pid = line.split()[0]
                return pid if pid.isdigit() else None
        return None

    def launch(self, variant, log_path, info):
        b = self.app_id(variant)
        self.simctl("terminate", self.udid, b)
        app = self._container(b, "app")
        exe = None
        if app:
            try:
                import plistlib
                exe = plistlib.loads((app / "Info.plist").read_bytes()).get("CFBundleExecutable")
            except Exception:
                exe = None
        log_path.parent.mkdir(parents=True, exist_ok=True)
        logf = open(log_path, "wb")
        pred = f'process == "{exe}"' if exe else f'subsystem CONTAINS "{b}"'
        lp = subprocess.Popen(["xcrun", "simctl", "spawn", self.udid, "log", "stream", "--level", "debug", "--style", "compact",
                               "--predicate", pred], stdout=logf, stderr=subprocess.STDOUT, start_new_session=True)
        if info.get("build") == "debug":
            port = self.metro.ensure(variant, self.vcfg(variant).get("metroEnv", {}), "ios", self.prefix)
            url = f"{self.scheme(variant)}://expo-development-client/?url=http%3A%2F%2Flocalhost%3A{port}"
            self.simctl("openurl", self.udid, url, check=True)
        else:
            self.simctl("launch", self.udid, b, check=True)

        def stop():
            try:
                os.killpg(lp.pid, signal.SIGTERM)
            except Exception:
                pass
            logf.close()

        return Launch(lambda: self._pid(b) is not None, stop, kill=lambda: self.simctl("terminate", self.udid, b))


def make_target(name: str, cfg: dict, metro: MetroManager | None) -> Target:
    tc = cfg["targets"].get(name)
    if not tc:
        raise DriverError(f"unknown target {name}; known: {', '.join(cfg['targets'])}")
    if tc["platform"] == "android":
        return AndroidTarget(name, tc, cfg, metro)
    if tc.get("kind") == "simulator":
        return IosSimTarget(name, tc, cfg, metro)
    return IosDeviceTarget(name, tc, cfg, metro)


# --------------------------------------------------------------------------------------------------------------------
# Thermal gate
# --------------------------------------------------------------------------------------------------------------------

IOS_STATES = ["nominal", "fair", "serious", "critical"]


class ThermalGate:
    def __init__(self, cfg: dict, journal: Journal, enabled: bool = True, overrides: dict | None = None):
        self.c = {**cfg.get("thermal", {}), **(overrides or {})}
        self.journal = journal
        # devices.json `thermal.enabled: false` turns the gate off by default;
        # `--gate` forces it on, `--no-gate` off. Readings are always logged.
        self.enabled = enabled and bool(self.c.get("enabled", True))
        self.last_ios_state: dict[str, str] = {}  # target -> state reported by the app at the end of the last plan

    def note_app_thermal(self, target: Target, thermal: dict | None) -> None:
        if thermal and isinstance(thermal.get("end"), dict):
            self.last_ios_state[target.name] = thermal["end"].get("state", "unknown")

    def wait(self, target: Target, label: str) -> dict:
        """Blocks until the target is cool enough. Returns the last reading (also logged to the journal)."""
        t0 = time.time()
        max_wait = float(self.c.get("maxWaitS", 900))
        poll = float(self.c.get("pollS", 15))
        if target.platform == "android":
            max_c = float(self.c.get("androidMaxBatteryC", 35.0))
            max_st = int(self.c.get("androidMaxStatus", 1))
            while True:
                r = target.readings()
                ok = (r.get("batteryC", 0) <= max_c) and (r.get("thermalStatus", 0) <= max_st)
                waited = round(time.time() - t0, 1)
                if not self.enabled or ok or target.kind == "emulator":
                    self.journal.event("gate", target=target.name, label=label, ok=ok, waitedS=waited, readings=r,
                                       limits={"batteryC": max_c, "thermalStatus": max_st}, enforced=self.enabled)
                    target.say(f"gate ok ({label}): battery {r.get('batteryC')} C, thermal status {r.get('thermalStatus')}, "
                               f"waited {waited}s" + ("" if ok else " [NOT ENFORCED]"))
                    return r
                if time.time() - t0 > max_wait:
                    self.journal.event("gate-timeout", target=target.name, label=label, waitedS=waited, readings=r)
                    target.say(f"gate TIMEOUT after {waited}s, proceeding hot: {r}")
                    return r
                self.journal.event("gate-wait", target=target.name, label=label, waitedS=waited, readings=r)
                target.say(f"gate wait ({label}): battery {r.get('batteryC')} C > {max_c} or status {r.get('thermalStatus')} > {max_st}; "
                           f"sleeping {poll:.0f}s")
                time.sleep(poll)
        # iOS: the host cannot read the thermal state; the app records ProcessInfo.thermalState at plan start/end
        # (results/<planId>/thermal.json, binaries built after C7). Gate on the state reported at the end of the
        # previous plan; when it was above the limit, cool down for iosCoolDownS (no way to re-poll without a run).
        st = self.last_ios_state.get(target.name)
        limit = self.c.get("iosMaxState", "fair")
        hot = st in IOS_STATES and IOS_STATES.index(st) > IOS_STATES.index(limit)
        waited = 0.0
        if self.enabled and hot and target.kind == "device":
            cool = float(self.c.get("iosCoolDownS", 180))
            target.say(f"gate wait ({label}): app reported thermalState={st} > {limit}; cooling down {cool:.0f}s")
            self.journal.event("gate-wait", target=target.name, label=label, lastAppThermalState=st, sleepS=cool)
            time.sleep(cool)
            waited = cool
        self.journal.event("gate", target=target.name, label=label, ok=not hot, waitedS=waited,
                           readings={"lastAppThermalState": st or "unknown (no thermal.json yet / binary built before C7)"})
        target.say(f"gate ok ({label}): last app thermalState {st or 'unknown'}, waited {waited:.0f}s")
        return {"lastAppThermalState": st}


# --------------------------------------------------------------------------------------------------------------------
# Plans
# --------------------------------------------------------------------------------------------------------------------

DATASET_ID = re.compile(r"^([a-z0-9][a-z0-9-]*):(.+)$")


def node_bin(cfg: dict) -> str | None:
    nb = expand(cfg.get("metro", {}).get("nodeBin", ""))
    cand = Path(nb) / "node" if nb else None
    if cand and cand.exists():
        return str(cand)
    return shutil.which("node")


def validate_files(cfg: dict, kind: str, files: list[Path]) -> tuple[int, list[str]]:
    """node bench/packages/schema/validate.js <kind> <files>. Returns (failed, fail lines)."""
    node = node_bin(cfg)
    if not node or not files:
        return 0, [] if files else []
    cp = run([node, str(VALIDATE_JS), kind, *map(str, files)], timeout=300)
    lines = out_text(cp).splitlines()
    fails = [l for l in lines if l.startswith("FAIL") or l.startswith("     ")]
    return sum(1 for l in lines if l.startswith("FAIL")), fails


def make_plan_id(prefix: str) -> str:
    """Always unique (B13 p: a reused planId whose done marker exists would not run): prefix + time stamp.
    A prefix that already carries the date gets only -HHMMSS."""
    if re.search(r"\d{4}-\d\d-\d\d", prefix):
        return f"{prefix}-{dt.datetime.now().strftime('%H%M%S')}"
    return f"{prefix}-{stamp()}"


def build_plan(spec: dict, *, allow_nonconforming: bool = False) -> dict:
    """Compact spec -> run plan. spec: {prefix, mode, description?, settings?, steps: [{adapterId, modelId, backend?,
    loadOpts?, runOpts?, inputs?: [...], dataset?: key, items?: [itemId...], smoke?: true, input?: id}]}"""
    mode = spec.get("mode", "smoke")
    prefix = spec.get("prefix") or ("smoke" if mode == "smoke" else "measure")
    if mode == "smoke" and not prefix.startswith("smoke"):
        prefix = f"smoke-{prefix}"
    plan_id = make_plan_id(prefix)
    steps = []
    for i, s in enumerate(spec["steps"]):
        st: dict[str, Any] = {"adapterId": s["adapterId"], "modelId": s["modelId"]}
        for k in ("backend", "loadOpts", "runOpts"):
            if s.get(k) is not None:
                st[k] = s[k]
        inputs: list[dict] = []
        if s.get("smoke") or s.get("input"):
            inputs.append({"id": s.get("input", "smoke"), "payload": {"smoke": True}})
        if s.get("dataset"):
            for item in s.get("items", []):
                inputs.append({"id": f"{s['dataset']}:{item}", "dataset": s["dataset"]})
        for inp in s.get("inputs", []):
            inp = dict(inp)
            m = DATASET_ID.match(inp.get("id", ""))
            if m and not inp.get("dataset"):
                inp["dataset"] = m.group(1)
            inputs.append(inp)
        if not inputs:
            raise DriverError(f"steps[{i}] has no inputs")
        if mode == "measure" and not allow_nonconforming:
            bad = [x["id"] for x in inputs if not DATASET_ID.match(x["id"]) or (x.get("dataset") and not x["id"].startswith(x["dataset"] + ":"))]
            if bad:
                raise DriverError(f"steps[{i}]: measure inputs must be '<datasetKey>:<itemId>' (scoring README): {bad[:5]}")
        st["inputs"] = inputs
        steps.append(st)
    plan = {"schemaVersion": "1.0.0", "planId": plan_id, "mode": mode,
            "description": spec.get("description", f"C7 driver plan ({mode})"), "createdAt": now_iso(), "steps": steps}
    if spec.get("settings"):
        plan["settings"] = spec["settings"]
    return plan


def plan_settings(plan: dict) -> dict:
    """Mirror of harness-ts `resolveSettings` (runplan.ts): smoke = 1 run per input, measure = warmups + repeats."""
    st = plan.get("settings") or {}
    if plan.get("mode") == "smoke":
        return {"warmups": 0, "repeats": 1, "interleave": False}
    return {"warmups": int(st.get("warmups", 3)), "repeats": int(st.get("repeats", 20)),
            "interleave": bool(st.get("interleave", True))}


def expected_results(plan: dict) -> int:
    """Result files a complete plan writes to results/<planId>/ (thermal.json and side files not counted).
    The harness (`expandPlan` + `executePlan`) writes one file per work item: step x input x (warmups + repeats), in
    both modes (smoke: 1 per input). Each warm-up and each repeat has its own runId (`__r<repeatIndex>`), so they are
    separate files. `interleave` only changes the order, not the count. Work items with the same runId (same
    adapter, model, backend and input id in two steps) overwrite one file, hence the set."""
    s = plan_settings(plan)
    n = s["warmups"] + s["repeats"]
    keys = set()
    for st in plan["steps"]:
        for inp in st["inputs"]:
            for r in range(n):
                keys.add((st["adapterId"], st["modelId"], st.get("backend"), inp["id"], r))
    return len(keys)


def plan_timeout_s(expected: int, debug: bool = False) -> float:
    """Outer bound per plan: TIMEOUT_BASE_S + TIMEOUT_PER_RESULT_S x expected (+ TIMEOUT_DEBUG_EXTRA_S for a dev client
    that bundles through Metro), capped at TIMEOUT_CAP_S. A stuck app is caught much earlier by the stall watchdog."""
    return float(min(TIMEOUT_CAP_S, TIMEOUT_BASE_S + TIMEOUT_PER_RESULT_S * expected + (TIMEOUT_DEBUG_EXTRA_S if debug else 0)))


class ProgressWatch:
    """No-new-result watchdog. `update(count, now, fingerprint=None)` records the result count and, when given, a
    fingerprint of the result files (e.g. the name -> size map); `stalled(now)` is true when neither has changed for
    more than stall_s seconds (since the launch + grace, or since the last progress). The fingerprint matters when the
    app overwrites files instead of adding them (a re-run of a planId whose results were still on the device, or two
    steps sharing a runId): the count stays flat while the app is busy. stall_s <= 0 disables it."""

    def __init__(self, stall_s: float, t0: float, grace_s: float = 0.0):
        self.stall_s = stall_s
        self.count = -1
        self.fingerprint = None
        self.last_progress = t0 + grace_s

    def update(self, count: int, now: float, fingerprint=None) -> bool:
        """Returns True when the count changed (for the progress line). A changed fingerprint with the same count
        resets the idle clock silently."""
        if fingerprint is not None and self.fingerprint is not None and fingerprint != self.fingerprint:
            self.last_progress = max(self.last_progress, now)
        if fingerprint is not None:
            self.fingerprint = fingerprint
        if count == self.count:
            return False
        if count > max(self.count, 0):
            self.last_progress = max(self.last_progress, now)
        self.count = count
        return True

    def idle_s(self, now: float) -> float:
        return max(0.0, now - self.last_progress)

    def stalled(self, now: float) -> bool:
        return self.stall_s > 0 and self.idle_s(now) > self.stall_s


def stale_results(ch: Channel, plan_id: str) -> list[str]:
    """Result files a previous run of the same planId left in results/<planId>/ on the device (an aborted or
    interrupted run that was never pulled). The harness restarts the plan from its first work item and overwrites
    them one by one, so they would be pulled as if they were this run's and keep the result count flat."""
    return [x for x in ch.listdir(f"results/{plan_id}") if x.endswith(".json") and x != "thermal.json"]


def clear_pending_plan(ch: Channel, plan_id: str) -> str | None:
    """After a plan that did not finish (stalled, timeout, app-died): make sure opening the app by hand does not start
    it again. Removes runplan.json when it still holds this plan; on the iPhone (devicectl cannot delete in an app
    container) writes the done marker instead, which makes the app drop runplan.json on its next start. Returns what
    was done, or None."""
    if not ch.exists("runplan.json"):
        return None
    txt = ch.read_text("runplan.json") or ""
    try:
        pid = json.loads(txt).get("planId")
    except Exception:
        pid = None
    if pid != plan_id:
        return None
    if isinstance(ch, IosDeviceChannel):
        with tempfile.TemporaryDirectory() as td:
            mk = Path(td) / "done"
            mk.write_text(f"{now_iso()} abandoned by the host driver\n")
            ch.push(mk, f"runplan.json.done-{plan_id}")
        return f"wrote runplan.json.done-{plan_id} (the app drops runplan.json on its next start)"
    ch.remove("runplan.json")
    return "removed runplan.json"


def summarize_result(r: dict) -> str:
    t = r.get("timing") or {}
    b = r.get("backend") or {}
    r1 = lambda v: "-" if v is None else f"{v:.0f}"
    # measure mode runs no sanity check: the result says sanity "skipped", which reads like a skipped step. Show the
    # outcome instead: "ok" (measured, no error) or "ERR".
    label = r.get("sanity", "?")
    if label == "skipped":
        label = "ERR" if r.get("error") else "ok"
    line = (f"{label:4} {r.get('adapterId', '?'):44} {r.get('model', {}).get('id', '?'):40} "
            f"{str(b.get('kind')):8} load {r1(t.get('loadWarmMs')):>6} e2e {r1(t.get('e2eMs')):>7} ms")
    if r.get("error"):
        line += f" | ERROR {r['error'].get('phase')}: {r['error'].get('message', '')[:160]}"
    elif r.get("sanityNote"):
        line += f" | {r['sanityNote'][:100]}"
    return line


# --------------------------------------------------------------------------------------------------------------------
# run one plan on one target
# --------------------------------------------------------------------------------------------------------------------

SIDE_KEYS = re.compile(r".*Path$")


def run_plan(target: Target, variant: str, plan: dict, out_dir: Path, *, log_dir: Path, journal: Journal,
             gate: ThermalGate | None, timeout_s: float | None = None, poll_s: float = 5.0,
             installed: dict | None = None, stall_s: float = DEFAULT_STALL_TIMEOUT_S, allow_locked: bool = False,
             keep_battery_saver: bool = False) -> dict:
    """Push, launch, wait for the done marker, pull results + side files. Never raises for adapter failures.
    Status: done | app-died | stalled (no new result for stall_s, app terminated) | timeout | disconnected (raises)."""
    plan_id = plan["planId"]
    if not target.connected():
        raise DriverError(f"{target.name} is not connected")
    inst = (installed or target.installed()).get(variant)
    if not inst:
        raise DriverError(f"variant {variant} not installed on {target.name}")
    ch = target.channel(variant, create=True)
    target.say(f"plan {plan_id}: {variant} ({inst['build']}, {inst['appId']}), {len(plan['steps'])} step(s), channel {ch.name}")
    reading = gate.wait(target, plan_id) if gate else {}
    done_rel = f"runplan.json.done-{plan_id}"
    if ch.exists(done_rel):
        raise DriverError(f"done marker for {plan_id} already on the device: use a fresh planId")
    # Locked phone check (and Android stay-on) BEFORE the push: a refused run must not leave a runplan.json behind.
    target.prepare_for_run(journal, allow_locked, keep_battery_saver)
    if ch.exists("runplan.json"):
        target.say("WARNING: a previous runplan.json is still pending on the device, overwriting it")
    results_rel = f"results/{plan_id}"
    stale = stale_results(ch, plan_id)
    if stale:
        if not ch.can_remove:
            raise DriverError(f"{len(stale)} result file(s) of {plan_id} from an earlier run are still on the device and "
                              f"{ch.name} cannot delete them: use --fresh-id")
        target.say(f"WARNING: {len(stale)} result file(s) of {plan_id} from an earlier run on the device; removing them "
                   "(the app restarts the plan from its first item and would overwrite them)")
        journal.event("staleResults", target=target.name, variant=variant, planId=plan_id, removed=len(stale))
        ch.remove(results_rel)
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "runplan.json"
        p.write_text(json.dumps(plan, indent=1))
        ch.push(p, "runplan.json")
    n_items = expected_results(plan)
    debug = inst["build"] == "debug"
    if timeout_s is None:
        timeout_s = plan_timeout_s(n_items, debug)
    log_path = log_dir / f"{'logcat' if target.platform == 'android' else 'console'}-{target.name}-{plan_id}.txt"
    t0 = time.time()
    journal.event("launch", target=target.name, variant=variant, planId=plan_id, build=inst["build"], appId=inst["appId"],
                  channel=ch.name, steps=len(plan["steps"]), expected=n_items, timeoutS=timeout_s, stallS=stall_s, gate=reading)
    launch = target.launch(variant, log_path, inst)
    status = "timeout"
    seen_alive = False
    warned_bg = False
    watch = ProgressWatch(stall_s, t0, grace_s=TIMEOUT_DEBUG_EXTRA_S if debug else 0.0)
    stall: dict | None = None
    saver_incidents: list[dict] = []
    saver_checked = t0
    try:
        while time.time() - t0 < timeout_s:
            time.sleep(poll_s)
            if ch.exists(done_rel):
                status = "done"
                break
            if not target.connected():
                # cable / USB hiccup: not an app death. Wait for the device to come back (the app keeps running).
                target.say("WARNING: device disconnected, waiting for it to come back")
                journal.event("disconnected", target=target.name, planId=plan_id, elapsedS=round(time.time() - t0, 1))
                while not target.connected() and time.time() - t0 < timeout_s:
                    time.sleep(10)
                if not target.connected():
                    status = "disconnected"
                    break
                target.say("device reconnected")
                journal.event("reconnected", target=target.name, planId=plan_id, elapsedS=round(time.time() - t0, 1))
                continue
            alive = launch.alive()
            if alive:
                seen_alive = True
            elif seen_alive or time.time() - t0 > 60:
                time.sleep(2)
                status = "done" if ch.exists(done_rel) else "app-died"
                if status == "app-died" and hasattr(target, "death_note"):
                    # Was it the low-memory killer, a native crash, a signal? (Android only; iOS has no such query.)
                    try:
                        why = target.death_note(variant)
                    except Exception as e:  # noqa: BLE001
                        why = f"exit-info query failed: {e}"
                    if why:
                        target.say(f"app died: {why}")
                        journal.event("app-died-reason", target=target.name, variant=variant, planId=plan_id, note=why)
                break
            fg = launch.foreground()
            if fg is False and not warned_bg:
                warned_bg = True
                target.say("WARNING: bench app is not in the foreground (expo-ai throws ERR_APP_BACKGROUND)")
                journal.event("background", target=target.name, planId=plan_id, elapsedS=round(time.time() - t0, 1))
            files = ch.walk_files(results_rel)
            cnt = len([x for x in files if x.endswith(".json") and not x.endswith("/thermal.json")])
            now = time.time()
            if watch.update(cnt, now, fingerprint=tuple(sorted(files.items()))):
                target.say(f"  {cnt}/{n_items} result(s) after {now - t0:.0f}s")
            if now - saver_checked >= BATTERY_SAVER_POLL_S:
                saver_checked = now
                inc = target.check_battery_saver(journal, keep_battery_saver, planId=plan_id,
                                                 elapsedS=round(now - t0, 1), results=cnt, expected=n_items)
                if inc:
                    saver_incidents.append(inc)
            if watch.stalled(now):
                if ch.exists(done_rel):
                    status = "done"
                    break
                # Process alive but silent: Samsung freezer, iOS suspension (auto-lock), a hung adapter.
                status = "stalled"
                note = None
                try:
                    note = launch.diagnose()
                except Exception as e:  # noqa: BLE001
                    note = f"diagnose failed: {e}"
                stall = {"reason": "stall", "idleS": round(watch.idle_s(now), 1), "stallTimeoutS": stall_s,
                         "results": cnt, "expected": n_items, "alive": alive, "foreground": fg, "note": note}
                target.say(f"STALLED: no new result for {watch.idle_s(now):.0f}s ({cnt}/{n_items}, process alive={alive}, "
                           f"foreground={fg}); terminating the app" + (f". {note}" if note else ""))
                journal.event("stalled", target=target.name, variant=variant, planId=plan_id,
                              elapsedS=round(now - t0, 1), **stall)
                break
    finally:
        if status not in ("done", "app-died", "disconnected"):
            # stalled / timeout / interrupted: the app may still be running (or frozen) with the plan; end it.
            # (disconnected: the device is gone and the app may still finish; its results stay on the device.)
            try:
                launch.kill()
            except Exception as e:  # noqa: BLE001
                target.say(f"terminating the app failed: {e}")
        try:
            launch.stop()
        except Exception as e:
            target.say(f"log capture failed: {e}")
    elapsed = round(time.time() - t0, 1)
    if status == "disconnected":
        journal.event("plan-finished", target=target.name, variant=variant, planId=plan_id, status=status, elapsedS=elapsed)
        raise DriverError(f"{target.name} disconnected during {plan_id}; results stay on the device under {ch.root_desc}/{results_rel}")
    target.say(f"plan {plan_id}: {status.upper()} after {elapsed}s; log {log_path}"
               + (f"; battery saver came on {len(saver_incidents)}x mid-run (at results "
                  f"{', '.join(str(i['results']) for i in saver_incidents)}), turned off" if saver_incidents else ""))
    if status != "done":
        try:
            cleared = clear_pending_plan(ch, plan_id)
            if cleared:
                target.say(f"pending plan cleared on the device: {cleared}")
                journal.event("plan-cleared", target=target.name, planId=plan_id, action=cleared)
        except DriverError as e:
            target.say(f"WARNING: could not clear the pending runplan.json: {e}")
    # ---- pull ----
    out_dir.mkdir(parents=True, exist_ok=True)
    pulled: list[Path] = []
    thermal = None
    side: list[str] = []
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        if ch.exists(results_rel):
            files = ch.pull_tree(results_rel, tmp)
            for f in files:
                rel = f.relative_to(tmp)
                if f.name == "thermal.json" and str(rel) == "thermal.json":
                    try:
                        thermal = json.loads(f.read_text())
                    except Exception:
                        thermal = None
                    # one per plan: <out>/thermal/<planId>/thermal.json (report.py finds it by name, C6)
                    tdst = out_dir / "thermal" / plan_id / "thermal.json"
                    tdst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(f, tdst)
                    side.append(str(tdst.relative_to(out_dir)))
                    continue
                dst = out_dir / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(f, dst)
                if dst.suffix == ".json":
                    pulled.append(dst)
    results = []
    for f in pulled:
        try:
            r = json.loads(f.read_text())
        except Exception:
            continue
        if "runId" not in r:
            continue
        results.append(r)
        # side files the app wrote next to the results (TTS audio, embedding vectors...): any output.*Path under the root
        out = r.get("output") if isinstance(r.get("output"), dict) else {}
        for k, v in out.items():
            if isinstance(v, str) and SIDE_KEYS.match(k):
                rel = ch.rel_of_device_path(v)
                if not rel:
                    continue
                dst = out_dir / os.path.basename(os.path.dirname(rel)) / os.path.basename(rel)
                try:
                    ch.pull_file(rel, dst)
                    side.append(str(dst.relative_to(out_dir)))
                except DriverError as e:
                    target.say(f"  side file {rel} not pulled: {e}")
    if gate:
        gate.note_app_thermal(target, thermal)
    failed, fail_lines = validate_files(target.root_cfg, "result", [f for f in pulled if "runId" in f.read_text()[:4000]])
    passes = sum(1 for r in results if r.get("sanity") == "pass")
    errors = sum(1 for r in results if r.get("error"))
    no_sanity = sum(1 for r in results if r.get("sanity") == "skipped" and not r.get("error"))
    fails = len(results) - passes - errors - no_sanity
    counts = ", ".join(s for s, n in ((f"{passes} pass", passes), (f"{fails} fail", fails), (f"{no_sanity} ok without sanity", no_sanity),
                                      (f"{errors} error", errors)) if n or s.endswith("pass"))
    target.say(f"pulled {len(results)} result(s) ({counts}), {len(side)} side file(s), "
               f"schema {'OK' if not failed else f'{failed} INVALID'} -> {out_dir}")
    for r in sorted(results, key=lambda r: r.get("ts", "")):
        target.say("  " + summarize_result(r))
    for l in fail_lines[:20]:
        target.say("  " + l)
    rec = {"target": target.name, "variant": variant, "planId": plan_id, "status": status, "elapsedS": elapsed,
           "results": len(results), "pass": passes, "expected": n_items, "sideFiles": side, "schemaInvalid": failed,
           "stall": stall, "batterySaverIncidents": saver_incidents,
           "appThermal": thermal, "log": str(log_path),
           "summary": [{"adapterId": r.get("adapterId"), "modelId": r.get("model", {}).get("id"), "sanity": r.get("sanity"),
                        "e2eMs": (r.get("timing") or {}).get("e2eMs"), "error": (r.get("error") or {}).get("message", None) and r["error"]["message"][:200]}
                       for r in results]}
    journal.event("plan-finished", **rec)
    return rec


# --------------------------------------------------------------------------------------------------------------------
# smoke catalog
# --------------------------------------------------------------------------------------------------------------------

def package_of(adapter_id: str) -> str | None:
    prefix = adapter_id.rsplit("/", 1)[0]
    return PACKAGE_OF_PREFIX.get(prefix, prefix)


def catalog_from_results() -> dict:
    """Builds smoke-catalog.json from bench/results/smoke/*: per platform and adapter the newest smoke input id and the
    model ids that ever passed (newest first), the variant that hosts it ('callstack' merged into 'main' in B9)."""
    rows: dict[tuple[str, str], dict] = {}
    for f in sorted((RESULTS_ROOT / "smoke").rglob("*.json")):
        try:
            r = json.loads(f.read_text())
        except Exception:
            continue
        if "adapterId" not in r or r.get("mode") != "smoke" or r["adapterId"].startswith("dummy/"):
            continue
        plat = (r.get("phone") or {}).get("platform")
        key = (plat, r["adapterId"])
        row = rows.setdefault(key, {"models": {}, "latest": None, "passBackends": []})
        if r.get("sanity") == "pass":
            row["passBackends"].append(((r.get("backend") or {}).get("requested"), r["ts"]))
        if row["latest"] is None or r["ts"] > row["latest"]["ts"]:
            row["latest"] = r
        mid = r["model"]["id"]
        prev = row["models"].get(mid)
        if r.get("sanity") == "pass" and (prev is None or r["ts"] > prev):
            row["models"][mid] = r["ts"]
        elif prev is None and r.get("sanity") != "pass":
            row["models"].setdefault(mid, "")
    out = []
    for (plat, aid), row in sorted(rows.items()):
        lr = row["latest"]
        variant = {"callstack": "main"}.get(lr.get("variant"), lr.get("variant"))
        passed = sorted([m for m, ts in row["models"].items() if ts], key=lambda m: row["models"][m], reverse=True)
        others = [m for m, ts in row["models"].items() if not ts]
        inp = re.sub(r"-(try\d+|r\d+|load\d+)$", "", lr["input"]["id"])  # probe suffixes
        # backend: CPU if a smoke ever passed with backend "cpu"; else adapter default if a default run passed; else the
        # newest passing explicit backend (e.g. ORT "xnnpack": its Android default NNAPI fails on these models, B4).
        pb = row["passBackends"]
        backend = None
        if any(b == "cpu" for b, _ in pb):
            backend = "cpu"
        elif pb and not any(b is None for b, _ in pb):
            cand = [b for b, _ in sorted(pb, key=lambda x: x[1], reverse=True) if isinstance(b, str) and re.fullmatch(r"[a-z0-9_-]{2,16}", b)]
            backend = cand[0] if cand else None
        e = {"platform": plat, "variant": variant, "adapterId": aid, "package": package_of(aid),
             "family": lr.get("family"), "input": inp, "modelIds": passed + others, "everPassed": bool(passed)}
        if backend:
            e["backend"] = backend
        out.append(e)
    # C7 l: result JSONs do not record the plan's loadOpts / runOpts, so steps that need them (Gemma 4 E2B on
    # react-native-litert-lm needs loadOpts.forceLoad) come from the hand-kept `overrides` map of the catalog itself,
    # preserved across `catalog --write`. Keys: "<adapterId>" or "<platform>:<adapterId>" (the platform key wins).
    overrides = DEFAULT_CATALOG_OVERRIDES
    try:
        overrides = json.loads(CATALOG_PATH.read_text()).get("overrides", overrides)
    except Exception:
        pass
    for e in out:
        ov = {**overrides.get(e["adapterId"], {}), **overrides.get(f"{e['platform']}:{e['adapterId']}", {})}
        for k in ("loadOpts", "runOpts"):
            if ov.get(k):
                e[k] = ov[k]
    return {"_comment": "Generated by `driver.py catalog --write` from bench/results/smoke/* (newest smoke input per adapter and "
                        "platform; modelIds = models that passed, newest first, then never-passing ones). smoke-all takes the "
                        "first model id that is seeded on the device (or a system model). `overrides` (kept across --write) "
                        "adds loadOpts / runOpts per adapter id or '<platform>:<adapterId>'. Edit by hand if needed.",
            "generatedAt": now_iso(), "overrides": overrides, "entries": out}


DEFAULT_CATALOG_OVERRIDES: dict = {
    "react-native-litert-lm/vlm": {"loadOpts": {"config": {"forceLoad": True}},
                                   "_why": "Gemma 4 E2B (2.6 GB) is refused by the package memory pre-flight without LLMConfig.forceLoad (B10 h); the adapter spreads loadOpts.config into loadModel()"},
}


def smoke_steps_for(target: Target, variant: str, catalog: dict, manifest: dict, *, seeded: set[str],
                    allow_download: bool, only: list[str] | None) -> tuple[list[dict], list[dict]]:
    excl = set(target.vcfg(variant).get("exclude", []))
    steps, skipped = [], []
    for e in catalog["entries"]:
        if e["platform"] != target.platform or e["variant"] != variant:
            continue
        if only and not any(o in e["adapterId"] for o in only):
            continue
        if e.get("package") in excl:
            skipped.append({"adapterId": e["adapterId"], "reason": f"{e['package']} excluded from this binary"})
            continue
        chosen = None
        for m in e["modelIds"]:
            if is_system_model(manifest, m) or m in seeded:
                chosen = m
                break
        if chosen is None and allow_download and e["modelIds"]:
            chosen = e["modelIds"][0]
        if chosen is None:
            skipped.append({"adapterId": e["adapterId"], "reason": f"model not on device ({', '.join(e['modelIds'][:3])})"})
            continue
        st = {"adapterId": e["adapterId"], "modelId": chosen, "inputs": [{"id": e["input"], "payload": {"smoke": True}}]}
        if e.get("backend"):
            st["backend"] = e["backend"]
        for k in ("loadOpts", "runOpts"):
            if e.get(k):
                st[k] = e[k]
        steps.append(st)
    return steps, skipped


def seeded_models(ch: Channel) -> set[str]:
    files = ch.walk_files("models")
    return {r.split("/")[1] for r, size in files.items() if r.count("/") >= 2 and size > 0 and not r.endswith(".part")}


# --------------------------------------------------------------------------------------------------------------------
# commands
# --------------------------------------------------------------------------------------------------------------------

def cmd_devices(args, cfg):
    names = args.targets or list(cfg["targets"])
    report = {}
    for n in names:
        t = make_target(n, cfg, None)
        entry: dict[str, Any] = {"platform": t.platform, "kind": t.kind}
        try:
            entry["connected"] = t.connected()
        except Exception as e:
            entry["connected"] = False
            entry["error"] = str(e)
        if entry["connected"]:
            try:
                entry["readings"] = t.readings()
                inst = t.installed()
                for v, info in inst.items():
                    if args.models:
                        try:
                            info["seededModels"] = sorted(seeded_models(t.channel(v)))
                        except Exception as e:
                            info["seededModels"] = f"? ({e})"
                entry["installed"] = inst
            except Exception as e:
                entry["error"] = str(e)
        report[n] = entry
    if args.json:
        print(json.dumps(report, indent=1))
        return 0
    for n, e in report.items():
        print(f"== {n} ({e['platform']} {e['kind']}): {'connected' if e['connected'] else 'NOT CONNECTED'}")
        if e.get("error"):
            print(f"   error: {e['error']}")
        if e.get("readings"):
            print(f"   readings: {json.dumps(e['readings'])}")
        for v, info in (e.get("installed") or {}).items():
            print(f"   {v:7} {info['appId']:34} {info['build']:8} channel {info['channel']:26} root {info['benchRoot']}")
            if "seededModels" in info:
                sm = info["seededModels"]
                print(f"           models ({len(sm) if isinstance(sm, list) else '?'}): {', '.join(sm) if isinstance(sm, list) else sm}")
    return 0


def cmd_install(args, cfg):
    t = make_target(args.target, cfg, None)
    t.install(args.variant, Path(args.artifact))
    print(json.dumps(t.installed().get(args.variant), indent=1))
    return 0


def cmd_seed(args, cfg):
    t = make_target(args.target, cfg, None)
    ch = t.channel(args.variant, create=True)
    manifest = load_manifest()
    have = ch.walk_files("models")
    for mid in args.models:
        if mid not in manifest:
            say(f"WARNING: {mid} not in manifest.json")
        src, how = resolve_model_dir(mid, manifest)
        if src.name != mid:
            say(f"{mid}: local files in {src.relative_to(BENCH)} (by {how})", t.prefix)
        if how.startswith("manifest files"):
            # a folder shared by several ids (whisper-base.en-rne holds the fp32 and the int8 .pte): only this id's files
            files = [src / f["name"] for f in manifest[mid]["files"]]
        else:
            files = [p for p in sorted(src.rglob("*")) if p.is_file() and not p.name.startswith(".")]
        need = sum(p.stat().st_size for p in files if have.get(f"models/{mid}/{p.relative_to(src)}") != p.stat().st_size)
        if t.platform == "android":
            free = (t.readings().get("dataFreeGb") or 0) * 1024 ** 3
            if need > free - 512 * 1024 ** 2:
                raise DriverError(f"{mid}: needs {need / 1e9:.2f} GB, only {free / 1e9:.2f} GB free on {t.name}")
        for p in files:
            rel = f"models/{mid}/{p.relative_to(src)}"
            if have.get(rel) == p.stat().st_size:
                say(f"skip {rel} (same size on device)", t.prefix)
                continue
            say(f"push {rel} ({p.stat().st_size / 1e6:.1f} MB) via {ch.name}", t.prefix)
            ch.push(p, rel)
    return 0


def _datafiles():
    """tools/plans/datafiles.py (stdlib): plan dataset paths -> local files, audio staging via the datasets venv."""
    plans_dir = str(BENCH / "tools" / "plans")
    if plans_dir not in sys.path:
        sys.path.insert(0, plans_dir)
    import datafiles  # noqa: E402
    return datafiles


def cmd_seed_data(args, cfg):
    """D0: push the dataset files a plan references (relative `uri` / `payload.image` = `data/<raw path>`) from
    bench/data/datasets/{staged,raw}/ to <benchRoot>/data/<raw path>. Audio that needs it is decoded to staged PCM16 WAVs
    first (datasets venv subprocess). Files already on the device with the same size are skipped."""
    df = _datafiles()
    plan = load_json(Path(args.plan))
    rels = df.plan_data_paths(plan)
    if not rels:
        say("plan references no dataset files (no relative uri / payload.image)")
        return 0
    try:
        local = df.local_files(rels, do_stage=not args.no_stage)
    except df.DataFileError as e:
        raise DriverError(str(e))
    t = make_target(args.target, cfg, None)
    ch = t.channel(args.variant, create=True)
    have = ch.walk_files("data")
    todo = [(rel, p) for rel, p in local.items() if have.get(rel) != p.stat().st_size]
    need = sum(p.stat().st_size for _, p in todo)
    if t.platform == "android":
        free = (t.readings().get("dataFreeGb") or 0) * 1024 ** 3
        if need > free - 512 * 1024 ** 2:
            raise DriverError(f"dataset files need {need / 1e9:.2f} GB, only {free / 1e9:.2f} GB free on {t.name}")
    say(f"{len(rels)} files referenced, {len(rels) - len(todo)} already on the device, pushing {len(todo)} "
        f"({need / 1e6:.1f} MB) via {ch.name}", t.prefix)
    for k, (rel, p) in enumerate(todo, 1):
        if args.verbose or k == len(todo) or k % 50 == 0:
            say(f"push [{k}/{len(todo)}] {rel} ({p.stat().st_size / 1e3:.0f} kB)", t.prefix)
        ch.push(p, rel)
    return 0


def cmd_migrate(args, cfg):
    """Android: move the internal (run-as) bench/models of a debuggable APK into the external files dir, on-device,
    file by file (no Mac round trip; one file of free space needed). After this the app uses the external root."""
    t = make_target(args.target, cfg, None)
    if t.platform != "android":
        raise DriverError("migrate is Android only")
    pkg = t.app_id(args.variant)
    ra = AndroidRunAsChannel(t, pkg)
    ext = AndroidExternalChannel(t, pkg)
    files = ra.walk_files("models")
    if not files and not ra.exists(""):
        raise DriverError(f"{pkg}: run-as refused or no internal bench dir (needs the debuggable APK installed)")
    ext.mkdirs("models")
    ext.mkdirs("results")
    total = sum(files.values())
    say(f"migrating {len(files)} file(s), {total / 1e9:.2f} GB: {ra.root_desc} -> {ext.root}", t.prefix)
    for rel, size in sorted(files.items()):
        if rel.endswith(".part"):
            continue
        dst = f"{ext.root}/{rel}"
        t.sh(f"mkdir -p {shlex.quote(os.path.dirname(dst))}")
        # The pipe matters: `run-as <pkg> cat src > dst` writes 0 bytes when dst is on the FUSE external storage (the
        # shell-opened fd is written from the app uid); `| cat > dst` makes the shell uid do the write.
        t.sh(f"run-as {pkg} cat {shlex.quote(ra.root + '/' + rel)} | cat > {shlex.quote(dst)}", timeout=3600)
        got = t.sh(f"stat -c %s {shlex.quote(dst)} 2>/dev/null").strip()
        if got != str(size):
            raise DriverError(f"size mismatch for {rel}: {got} != {size}; internal copy kept")
        if not args.keep:
            ra.remove(rel)
        say(f"  {rel} ({size / 1e6:.1f} MB) ok", t.prefix)
    if not args.keep:
        ra._ra(f"find {ra.root}/models -type d -empty -delete")
    say(f"done; app {pkg} now resolves its bench root to {ext.root}", t.prefix)
    return 0


def cmd_plan(args, cfg):
    if args.spec:
        spec = load_json(Path(args.spec))
    else:
        steps = []
        for s in args.step or []:
            kv = dict(x.split("=", 1) for x in s.split(","))
            st: dict[str, Any] = {"adapterId": kv["adapter"], "modelId": kv["model"]}
            if kv.get("backend"):
                st["backend"] = kv["backend"]
            if kv.get("dataset"):
                st["dataset"] = kv["dataset"]
                st["items"] = kv.get("items", "").split("+") if kv.get("items") else []
            else:
                st["input"] = kv.get("input", "smoke")
            steps.append(st)
        settings = {}
        for k in ("warmups", "repeats", "cooldownMs"):
            if getattr(args, k) is not None:
                settings[k] = getattr(args, k)
        if args.interleave is not None:
            settings["interleave"] = args.interleave == "yes"
        spec = {"prefix": args.prefix, "mode": args.mode, "steps": steps, "settings": settings or None}
    plan = build_plan(spec, allow_nonconforming=args.allow_nonconforming)
    out = Path(args.out) if args.out else Path(tempfile.gettempdir()) / "c7-plans" / f"{plan['planId']}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(plan, indent=1))
    failed, lines = validate_files(cfg, "runplan", [out])
    if failed:
        print("\n".join(lines))
        raise DriverError("generated plan is not schema-valid")
    print(out)
    return 0


def _session(args, out_dir: Path) -> tuple[Journal, Path]:
    log_dir = Path(args.log_dir) if args.log_dir else DEFAULT_LOG_DIR
    sid = stamp()
    j = Journal(out_dir / "driver-logs" / f"driver-log-{sid}.jsonl")
    return j, log_dir


def cmd_run(args, cfg):
    log_dir = Path(args.log_dir) if args.log_dir else DEFAULT_LOG_DIR
    metro = MetroManager(cfg, log_dir)
    t = make_target(args.target, cfg, metro)
    plan = load_json(Path(args.plan))
    if args.fresh_id:
        base = re.sub(r"-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d$", "", plan["planId"])
        plan["planId"] = f"{base}-{stamp()}"
    out_dir = Path(args.out) if args.out else RESULTS_ROOT / ("smoke" if plan["mode"] == "smoke" else "runs") / t.cfg["resultsDir"]
    journal = Journal(out_dir / "driver-logs" / f"driver-log-{stamp()}.jsonl")
    gate = ThermalGate(cfg, journal, enabled=_gate_enabled(args, cfg), overrides=_gate_overrides(args))
    journal.event("session", command="run", argv=sys.argv[1:], target=t.name)
    t.session_journal = journal
    interrupted = False
    try:
        rec = run_plan(t, args.variant, plan, out_dir, log_dir=log_dir, journal=journal, gate=gate, timeout_s=args.timeout,
                       stall_s=args.stall_timeout, allow_locked=args.allow_locked,
                       keep_battery_saver=args.keep_battery_saver)
    except KeyboardInterrupt:  # Ctrl-C / SIGTERM / SIGHUP: never turn the saver back on
        interrupted = True
        raise
    finally:
        t.after_runs(restore_battery_saver=getattr(args, "restore_battery_saver", False) and not interrupted)
        if not args.keep_metro:
            metro.stop_all()
    return 0 if rec["status"] == "done" else 3


def _gate_enabled(args, cfg: dict) -> bool:
    """--no-gate wins, then --gate, then devices.json thermal.enabled (default true)."""
    if getattr(args, "no_gate", False):
        return False
    if getattr(args, "gate", False):
        return True
    return bool(cfg.get("thermal", {}).get("enabled", True))


def _gate_overrides(args) -> dict:
    o = {}
    if getattr(args, "max_battery_c", None) is not None:
        o["androidMaxBatteryC"] = args.max_battery_c
    if getattr(args, "gate_max_wait", None) is not None:
        o["maxWaitS"] = args.gate_max_wait
    return o


def cmd_smoke_all(args, cfg):
    log_dir = Path(args.log_dir) if args.log_dir else DEFAULT_LOG_DIR
    metro = MetroManager(cfg, log_dir)
    catalog = load_json(CATALOG_PATH)
    manifest = load_manifest()
    targets = [make_target(n, cfg, metro) for n in args.targets]
    day = dt.date.today().isoformat()
    # ---- schedule: per target, round-robin over variants (blocks of --block-size steps) ----
    schedules: dict[str, list[tuple[str, dict]]] = {}
    skipped_all: dict[str, dict] = {}
    installed_all: dict[str, dict] = {}
    journals: dict[str, Journal] = {}
    for t in targets:
        if not t.connected():
            raise DriverError(f"{t.name} is not connected")
        if not args.dry_run:
            t.ensure_unlocked(NULL_JOURNAL, args.allow_locked)
        inst = t.installed()
        installed_all[t.name] = inst
        variants = [v for v in (args.variants or VARIANTS) if v in inst]
        per_variant_blocks: dict[str, list[list[dict]]] = {}
        skipped_all[t.name] = {"variantsNotInstalled": [v for v in (args.variants or VARIANTS) if v not in inst]}
        for v in variants:
            seeded = seeded_models(t.channel(v, create=True))
            steps, skipped = smoke_steps_for(t, v, catalog, manifest, seeded=seeded, allow_download=args.allow_download,
                                             only=args.only)
            skipped_all[t.name][v] = skipped
            if not steps:
                continue
            bs = args.block_size or len(steps)
            per_variant_blocks[v] = [steps[i:i + bs] for i in range(0, len(steps), bs)]
        sched = []
        rnd = 0
        while any(rnd < len(b) for b in per_variant_blocks.values()):
            for v in variants:
                blocks = per_variant_blocks.get(v, [])
                if rnd < len(blocks):
                    part = f"-b{rnd + 1}" if len(blocks) > 1 else ""
                    spec = {"prefix": f"smoke-{day}-c7-{t.cfg['resultsDir']}-{v}{part}", "mode": "smoke",
                            "description": f"C7 smoke-all, {t.name}, variant {v}, block {rnd + 1}/{len(blocks)}",
                            "settings": {"stopOnError": False}, "steps": blocks[rnd]}
                    sched.append((v, spec))
            rnd += 1
        schedules[t.name] = sched
        out_dir = Path(args.out_root) / t.cfg["resultsDir"] if args.out_root else RESULTS_ROOT / "smoke" / t.cfg["resultsDir"]
        journals[t.name] = Journal(out_dir / "driver-logs" / f"driver-log-{stamp()}.jsonl")
        journals[t.name].event("session", command="smoke-all", argv=sys.argv[1:], target=t.name, installed=inst,
                               skipped=skipped_all[t.name], schedule=[(v, len(s["steps"])) for v, s in sched])
        t.say("installed: " + (", ".join(f"{v} ({i['build']})" for v, i in inst.items()) or "none"))
        for v in variants:
            for s in skipped_all[t.name].get(v, []):
                t.say(f"skip {v} {s['adapterId']}: {s['reason']}")
        t.say("schedule: " + " -> ".join(f"{v}[{len(s['steps'])}]" for v, s in sched))
    if args.dry_run:
        return 0
    records: dict[str, list[dict]] = {t.name: [] for t in targets}

    def _smoke_target(t: Target, journal: Journal, gate: ThermalGate, out_dir: Path) -> None:
        for i, (v, spec) in enumerate(schedules[t.name]):
            if i > 0 and args.cooldown:
                t.say(f"cooldown {args.cooldown}s between blocks")
                journal.event("cooldown", target=t.name, seconds=args.cooldown)
                time.sleep(args.cooldown)
            resumes = 0
            while True:
                plan = build_plan(spec)
                try:
                    rec = run_plan(t, v, plan, out_dir, log_dir=log_dir / t.name, journal=journal, gate=gate,
                                   timeout_s=args.timeout, installed=installed_all[t.name],
                                   stall_s=args.stall_timeout, allow_locked=args.allow_locked,
                                   keep_battery_saver=args.keep_battery_saver)
                except DriverError as e:
                    t.say(f"DRIVER ERROR in {plan['planId']}: {e}")
                    journal.event("driver-error", target=t.name, planId=plan["planId"], error=str(e))
                    rec = {"target": t.name, "variant": v, "planId": plan["planId"], "status": "driver-error", "error": str(e),
                           "results": 0, "pass": 0, "expected": expected_results(plan)}
                    if isinstance(e, PhoneLocked):
                        records[t.name].append(rec)
                        t.say(f"{'battery saver on' if isinstance(e, BatterySaverOn) else 'phone locked'}: "
                              "skipping the remaining blocks of this target")
                        return
                records[t.name].append(rec)
                # App died (OOM kill, native crash) or stalled (hung adapter; the watchdog terminated the app): the
                # step without a result that ran first is the culprit; record it as crashed and resume the
                # remaining steps in a new plan (smoke steps run in plan order).
                if rec["status"] not in ("app-died", "stalled") or resumes >= args.max_resumes:
                    break
                done_keys = {(x["adapterId"], x["modelId"]) for x in rec.get("summary", [])}
                rest = [st for st in spec["steps"] if (st["adapterId"], st["modelId"]) not in done_keys]
                if len(rest) <= 1:
                    if rest:
                        rec.setdefault("crashed", []).append(rest[0]["adapterId"])
                    break
                crashed = rest[0]
                rec.setdefault("crashed", []).append(crashed["adapterId"])
                t.say(f"app {'stalled' if rec['status'] == 'stalled' else 'died'} in {crashed['adapterId']} ({crashed['modelId']}): "
                      f"resuming the {len(rest) - 1} remaining step(s)")
                journal.event("adapter-crash", target=t.name, variant=v, planId=plan["planId"], adapterId=crashed["adapterId"],
                              modelId=crashed["modelId"], log=rec.get("log"), status=rec["status"])
                resumes += 1
                spec = {**spec, "prefix": re.sub(r"(-r\d+)?$", f"-r{resumes}", spec["prefix"], count=1), "steps": rest[1:]}

    def worker(t: Target):
        journal = journals[t.name]
        gate = ThermalGate(cfg, journal, enabled=_gate_enabled(args, cfg), overrides=_gate_overrides(args))
        out_dir = Path(args.out_root) / t.cfg["resultsDir"] if args.out_root else RESULTS_ROOT / "smoke" / t.cfg["resultsDir"]
        t.session_journal = journal
        finished = False
        try:
            _smoke_target(t, journal, gate, out_dir)
            finished = True
        finally:
            # the last plan of this target: restore the battery saver only with --restore-battery-saver and not on Ctrl-C
            t.after_runs(restore_battery_saver=getattr(args, "restore_battery_saver", False) and finished)

    try:
        if args.sequential or len(targets) == 1:
            for t in targets:
                worker(t)
        else:
            # daemon: Ctrl-C / SIGTERM in the main thread ends the driver (cleanups run) instead of waiting for workers
            ths = [threading.Thread(target=worker, args=(t,), name=t.name, daemon=True) for t in targets]
            for th in ths:
                th.start()
            for th in ths:
                th.join()
    finally:
        if not args.keep_metro:
            metro.stop_all()
    # ---- summary ----
    print("\n==== smoke-all summary ====")
    rc = 0
    for t in targets:
        recs = records[t.name]
        print(f"{t.name}:")
        for r in recs:
            print(f"  {r['variant']:7} {r['planId']:70} {r['status']:12} {r['pass']}/{r['results']} pass of {r['expected']} expected"
                  + (f"; app died in {', '.join(r['crashed'])}" if r.get("crashed") else "")
                  + (f"; battery saver came on {len(r['batterySaverIncidents'])}x mid-run" if r.get("batterySaverIncidents") else ""))
            if r["status"] not in ("done", "app-died"):
                rc = 3
        skipped = skipped_all[t.name]
        if skipped.get("variantsNotInstalled"):
            print(f"  not installed: {', '.join(skipped['variantsNotInstalled'])}")
        for v in VARIANTS:
            for s in skipped.get(v, []) or []:
                print(f"  skipped {v} {s['adapterId']}: {s['reason']}")
        journals[t.name].event("smoke-all-finished", target=t.name, records=[{k: r.get(k) for k in ("variant", "planId", "status", "pass", "results", "expected", "batterySaverIncidents")} for r in recs])
    return rc


def cmd_restore_battery_saver(args, cfg):
    """Writes back the battery saver settings stored in STATE_DIR by the first session that turned the saver off
    (`cmd power set-mode 1` when low_power was 1) and deletes the state file. The driver never does this by itself."""
    t = make_target(args.target, cfg, None)
    if not isinstance(t, AndroidTarget):
        t.say("battery saver handling is Android-only: nothing to restore")
        return 0
    saved = t._saver_saved()
    if saved is None:
        t.say(f"no battery saver state file ({t._saver_state()}): nothing to restore")
        return 0
    if not t.connected():
        raise DriverError(f"{t.name} is not connected; the state file {t._saver_state()} stays")
    prev = t.restore_battery_saver()
    for k, v in (prev or {}).items():
        t.say(f"  {k} = {'(deleted)' if v == 'null' else v}")
    t.say(f"battery saver settings restored{' (cmd power set-mode 1)' if (prev or {}).get('low_power') == '1' else ''}; "
          f"removed {t._saver_state()}; battery saver is now {'ON' if t.battery_saver_on() else 'OFF'}")
    return 0


def cmd_clear_plan(args, cfg):
    """Removes a pending runplan.json that has no done marker (iPhone: writes its done marker, the app then drops the
    file on its next start), so that opening the app by hand does not start a stale plan."""
    t = make_target(args.target, cfg, None)
    if not t.connected():
        raise DriverError(f"{t.name} is not connected")
    inst = t.installed()
    bad = [v for v in args.variants if v not in VARIANTS]
    if bad:
        raise DriverError(f"unknown variant(s) {bad}; known: {', '.join(VARIANTS)}")
    for v in args.variants or [v for v in VARIANTS if v in inst]:
        if v not in inst:
            say(f"{v}: not installed", t.prefix)
            continue
        ch = t.channel(v)
        if not ch.exists("runplan.json"):
            say(f"{v}: no runplan.json", t.prefix)
            continue
        try:
            pid = json.loads(ch.read_text("runplan.json") or "{}").get("planId")
        except Exception:
            pid = None
        if not pid:
            if isinstance(ch, IosDeviceChannel):
                say(f"{v}: runplan.json without a readable planId; devicectl cannot delete it, launch the app once", t.prefix)
            else:
                ch.remove("runplan.json")
                say(f"{v}: removed unreadable runplan.json", t.prefix)
            continue
        if ch.exists(f"runplan.json.done-{pid}"):
            say(f"{v}: runplan.json of {pid} already has its done marker (the app drops it on start)", t.prefix)
            if not isinstance(ch, IosDeviceChannel):
                ch.remove("runplan.json")
            continue
        say(f"{v}: {pid}: {clear_pending_plan(ch, pid)}", t.prefix)
    return 0


def cmd_catalog(args, cfg):
    cat = catalog_from_results()
    if args.write:
        CATALOG_PATH.write_text(json.dumps(cat, indent=1) + "\n")
        print(f"wrote {CATALOG_PATH} ({len(cat['entries'])} entries)")
    else:
        for e in cat["entries"]:
            print(f"{e['platform']:7} {e['variant']:6} {e['adapterId']:46} {str(e.get('backend', '-')):8} {e['input'][:40]:40} {', '.join(e['modelIds'][:3])}")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="driver.py", description="C7 host driver for the bench app (see README.md)")
    ap.add_argument("--config", help=f"targets file (default {CONFIG_PATH.relative_to(REPO)})")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("devices", help="connected targets, installed variants (build, data channel), storage, battery/thermal")
    p.add_argument("targets", nargs="*")
    p.add_argument("--models", action="store_true", help="also list seeded model ids per variant")
    p.add_argument("--json", action="store_true")

    p = sub.add_parser("install", help="install an APK / .app for a variant")
    p.add_argument("target"); p.add_argument("variant", choices=VARIANTS); p.add_argument("artifact")

    p = sub.add_parser("seed", help="push model files from bench/data/models/files/<folder of the id>/ into the app's bench/models/<id>/")
    p.add_argument("target"); p.add_argument("variant", choices=VARIANTS); p.add_argument("models", nargs="+")

    p = sub.add_parser("seed-data", help="push the dataset files a plan references (data/...) into <benchRoot>/data/ (D0)")
    p.add_argument("target"); p.add_argument("variant", choices=VARIANTS); p.add_argument("plan")
    p.add_argument("--no-stage", action="store_true", help="fail instead of decoding audio to staged PCM16 WAVs")
    p.add_argument("--verbose", action="store_true", help="one line per pushed file")

    p = sub.add_parser("migrate", help="Android: move internal (run-as) models of a debuggable APK to the external bench root, on-device")
    p.add_argument("target"); p.add_argument("variant", choices=VARIANTS)
    p.add_argument("--keep", action="store_true", help="copy instead of move")

    p = sub.add_parser("plan", help="generate a run plan (fresh unique planId) from a compact spec or --step flags")
    p.add_argument("--spec", help="JSON spec file (see README)")
    p.add_argument("--prefix", default="smoke-c7")
    p.add_argument("--mode", choices=["smoke", "measure"], default="smoke")
    p.add_argument("--step", action="append", help="adapter=<id>,model=<id>[,backend=<b>][,input=<id>|,dataset=<key>,items=<a+b+c>]")
    p.add_argument("--warmups", type=int); p.add_argument("--repeats", type=int); p.add_argument("--cooldownMs", type=int)
    p.add_argument("--interleave", choices=["yes", "no"])
    p.add_argument("--allow-nonconforming", action="store_true", help="measure plans: allow input ids that are not <datasetKey>:<itemId>")
    p.add_argument("--out")

    def common_run(p):
        p.add_argument("--log-dir", help=f"logcat / console logs (default {DEFAULT_LOG_DIR})")
        p.add_argument("--timeout", type=float, help="seconds per plan (default: derived from the item count)")
        p.add_argument("--no-gate", action="store_true", help="log thermal readings but do not wait (the default since devices.json thermal.enabled is false)")
        p.add_argument("--gate", action="store_true", help="wait for the thermal gate even when devices.json has thermal.enabled false")
        p.add_argument("--max-battery-c", type=float, help="Android battery temperature limit (default from devices.json)")
        p.add_argument("--gate-max-wait", type=float, help="seconds to wait for the gate before proceeding hot")
        p.add_argument("--keep-metro", action="store_true", help="leave Metro servers started by the driver running")
        p.add_argument("--stall-timeout", type=float, default=DEFAULT_STALL_TIMEOUT_S,
                       help=f"seconds without a new result file before the app is terminated and the plan is recorded as "
                            f"'stalled' (default {DEFAULT_STALL_TIMEOUT_S}; 0 disables)")
        p.add_argument("--allow-locked", action="store_true", help="start even when the phone is locked (refused by default)")
        p.add_argument("--keep-battery-saver", action="store_true",
                       help="Android: leave battery saver on (only warn); by default the driver turns it off at the start "
                            "and whenever it comes back mid-run, and refuses to start when it stays on")
        p.add_argument("--restore-battery-saver", action="store_true",
                       help="Android: at the end (run: of this plan, e.g. the last of a queue; smoke-all: of every target's "
                            "last plan) restore the battery saver settings stored before the driver first turned it off; "
                            "by default it stays off (see `restore-battery-saver`)")

    p = sub.add_parser("run", help="run one plan on one target: push, launch, wait, pull, validate")
    p.add_argument("target"); p.add_argument("variant", choices=VARIANTS); p.add_argument("plan")
    p.add_argument("--out", help="results dir (default bench/results/<smoke|runs>/<resultsDir>)")
    p.add_argument("--fresh-id", action="store_true", help="replace the plan's timestamp suffix with a new one")
    common_run(p)

    p = sub.add_parser("smoke-all", help="smoke every installed variant on the given targets, interleaved, through the thermal gate")
    p.add_argument("targets", nargs="+")
    p.add_argument("--variants", nargs="*", choices=VARIANTS)
    p.add_argument("--only", nargs="*", help="substring filter on adapter ids")
    p.add_argument("--block-size", type=int, default=0, help="steps per block (0 = one block per variant)")
    p.add_argument("--cooldown", type=float, default=0, help="seconds between blocks (on top of the gate)")
    p.add_argument("--allow-download", action="store_true", help="also run adapters whose model is not seeded (app downloads it)")
    p.add_argument("--max-resumes", type=int, default=3, help="after an app death, resume the remaining steps up to N times")
    p.add_argument("--sequential", action="store_true", help="targets one after another instead of in parallel")
    p.add_argument("--out-root", help="default bench/results/smoke (one folder per target)")
    p.add_argument("--dry-run", action="store_true")
    common_run(p)

    p = sub.add_parser("clear-plan", help="neutralise a pending runplan.json left by an unfinished plan (models and results stay)")
    p.add_argument("target"); p.add_argument("variants", nargs="*", help=f"default: every installed one of {', '.join(VARIANTS)}")

    p = sub.add_parser("restore-battery-saver",
                       help="Android: restore the battery saver settings stored before the driver first turned it off, delete the state file")
    p.add_argument("target")

    p = sub.add_parser("catalog", help="(re)generate smoke-catalog.json from bench/results/smoke")
    p.add_argument("--write", action="store_true")

    args = ap.parse_args(argv)
    cfg = load_config(Path(args.config) if args.config else None)
    fn = {"devices": cmd_devices, "install": cmd_install, "seed": cmd_seed, "seed-data": cmd_seed_data, "migrate": cmd_migrate, "plan": cmd_plan,
          "run": cmd_run, "smoke-all": cmd_smoke_all, "clear-plan": cmd_clear_plan, "catalog": cmd_catalog,
          "restore-battery-saver": cmd_restore_battery_saver}[args.cmd]
    install_signal_handlers()
    try:
        return fn(args, cfg)
    except DriverError as e:
        say(f"ERROR: {e}")
        return 2
    except KeyboardInterrupt:
        say("interrupted")
        return 130
    finally:
        run_cleanups()


def install_signal_handlers() -> None:
    """SIGTERM / SIGHUP behave like Ctrl-C (KeyboardInterrupt in the main thread), so every `finally` runs and the
    registered cleanups restore stay_on_while_plugged_in (battery saver stays off, see BATTERY_SAVER_OFF). atexit covers
    other exits. SIGKILL cannot be caught: the previous stay-on value then stays in STATE_DIR and the next session
    restores it."""
    def handler(signum, _frame):
        raise KeyboardInterrupt(f"signal {signum}")
    for sig in (signal.SIGTERM, signal.SIGHUP):
        try:
            signal.signal(sig, handler)
        except (ValueError, OSError):
            pass  # not the main thread / unsupported
    atexit.register(run_cleanups)


if __name__ == "__main__":
    sys.exit(main())
