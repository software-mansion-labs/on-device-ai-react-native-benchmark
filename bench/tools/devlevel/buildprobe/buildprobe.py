#!/usr/bin/env python3
"""D4 (plan 4.1 `buildTimeClean`, `appSizeDelta`): clean Release builds of one-library probe apps.

Usage (Python 3.9, run from anywhere):
  python3 -I bench/tools/devlevel/buildprobe/buildprobe.py list
  python3 -I bench/tools/devlevel/buildprobe/buildprobe.py run <probe> <ios|android> [--rep N] [--force] [--keep]
  python3 -I bench/tools/devlevel/buildprobe/buildprobe.py queue <ios|android> [--probes a,b] [--reps-base N] [--force] [--no-restore]
  python3 -I bench/tools/devlevel/buildprobe/buildprobe.py summarize
  python3 -I bench/tools/devlevel/buildprobe/buildprobe.py restore-nm

One probe = bench/apps/rn copied to bench/apps/rn-probe (never the measurement app itself) with only the probe's
packages autolinked (see probes.json). Per build: rsync the app, write the probe's variants.json into the copy,
`scripts/variant.js main` (autolinking exclude in the copy's package.json), `expo prebuild --clean --no-install`,
`pod install` (iOS, timed separately), then the timed build:
  iOS     xcodebuild -sdk iphoneos -configuration Release -arch arm64, unsigned, empty DerivedData under /tmp
  Android ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a --no-build-cache, daemons stopped first
Clean state: fresh ios/ or android/, Metro transform cache cleared, and (Android) every Gradle output dir inside
node_modules / bench/native (`build`, `.cxx`, `.gradle`, `.kotlin` of Gradle projects) moved away first (the first
time into a stash under bench/apps/rn-probe/.nm-stash, later deleted); `restore-nm` puts the stash back so the
measurement app's incremental state is as before. Global caches (~/.gradle, CocoaPods, prebuilt React Native /
Expo artifacts) stay warm.
Result: bench/data/developer-level/_snapshot/buildprobe/<probe>.<platform>[.rN].json
"""
import argparse, datetime, fcntl, json, os, re, shutil, statistics, subprocess, sys, tempfile, time, zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
HERE = Path(__file__).resolve().parent
SRC_APP = REPO / "bench/apps/rn"
APP = REPO / "bench/apps/rn-probe"
OUT = REPO / "bench/data/developer-level/_snapshot/buildprobe"
SUMMARY = REPO / "bench/data/developer-level/_snapshot/buildprobe-summary.json"
STASH = APP / ".nm-stash"
LOGS = APP / ".logs"
NODE_BIN = Path.home() / ".nvm/versions/node/v22.23.2/bin"
ANDROID_HOME = Path.home() / "Library/Android/sdk"
BUILD_TIMEOUT = 3 * 3600
PROBES = json.loads((HERE / "probes.json").read_text())
GRADLE_ARGS = []  # --gradle-arg: extra arguments of the timed Gradle build (recorded in buildCommand)


def use_set(name):
    """--set NAME: results go to _snapshot/buildprobe-NAME/ and buildprobe-summary-NAME.json, so a later re-measurement
    of one library (with its own `base` builds of the same day) does not overwrite the first snapshot."""
    global OUT, SUMMARY
    if not re.fullmatch(r"[A-Za-z0-9._-]+", name):
        raise SystemExit("--set: letters, digits, . _ - only")
    OUT = REPO / f"bench/data/developer-level/_snapshot/buildprobe-{name}"
    SUMMARY = REPO / f"bench/data/developer-level/_snapshot/buildprobe-summary-{name}.json"


def package_state(pkgs):
    """What the build of a package depends on besides its version (react-native-executorch >= 1.0 links the backends
    listed in rne-build-config.json, written at postinstall from the app's package.json block)."""
    st = {}
    rne = REPO / "node_modules/react-native-executorch"
    if "react-native-executorch" in pkgs and (rne / "rne-build-config.json").exists():
        st["rneBuildConfig"] = json.loads((rne / "rne-build-config.json").read_text())
        mlx = rne / "third-party/ios/MLXBackend.xcframework/ios-arm64/libMLXBackend.a"
        if mlx.exists():
            st["libMLXBackendSha256"] = out(["shasum", "-a", "256", str(mlx)]).split(" ")[0]
    return st


def env():
    e = dict(os.environ)
    e["PATH"] = f"{NODE_BIN}:{e.get('PATH', '')}"
    e.setdefault("ANDROID_HOME", str(ANDROID_HOME))
    e.setdefault("ANDROID_SDK_ROOT", e["ANDROID_HOME"])
    e.update({"CI": "1", "EXPO_NO_GIT_STATUS": "1", "EXPO_NO_TELEMETRY": "1", "BENCH_VARIANT": "main", "LANG": "en_US.UTF-8", "LC_ALL": "en_US.UTF-8"})
    e.pop("BENCH_EXCLUDE", None)
    return e


def sh(cmd, cwd=None, log=None, timeout=None, check=False):
    """Run `cmd` (list), stream to `log` (Path) if given; return (exit code, wall seconds)."""
    t0 = time.monotonic()
    if log:
        with open(log, "ab") as f:
            f.write(f"\n$ {' '.join(map(str, cmd))}  (cwd {cwd})\n".encode())
            f.flush()
            try:
                rc = subprocess.run(cmd, cwd=cwd, env=env(), stdout=f, stderr=subprocess.STDOUT, timeout=timeout).returncode
            except subprocess.TimeoutExpired:
                f.write(f"\nTIMEOUT after {timeout} s\n".encode())
                rc = 124
    else:
        rc = subprocess.run(cmd, cwd=cwd, env=env(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=timeout).returncode
    dt = time.monotonic() - t0
    if check and rc != 0:
        raise RuntimeError(f"{cmd} -> {rc}")
    return rc, round(dt, 1)


def out(cmd, cwd=None):
    try:
        return subprocess.run(cmd, cwd=cwd, env=env(), capture_output=True, text=True, timeout=120).stdout.strip()
    except Exception as ex:  # noqa: BLE001
        return f"error: {ex}"


def tail(path, n=40):
    try:
        return path.read_text(errors="replace").splitlines()[-n:]
    except Exception:
        return []


def probe_def(pid):
    for p in PROBES["probes"]:
        if p["id"] == pid:
            return p
    raise SystemExit(f"unknown probe {pid}; known: {', '.join(p['id'] for p in PROBES['probes'])}")


def all_excludable():
    src = json.loads((SRC_APP / "variants.json").read_text())
    from_variants = [x for k, v in src.items() if not k.startswith("_") for x in v]
    return sorted(set(PROBES["aiPackages"]) | set(PROBES["peerNatives"]) | set(from_variants)), src.get("_unlinked", [])


def result_path(pid, platform, rep):
    return OUT / (f"{pid}.{platform}.json" if rep <= 1 else f"{pid}.{platform}.r{rep}.json")


# ---------------------------------------------------------------- copy + configuration

def sync_copy(pkgs, log):
    APP.mkdir(parents=True, exist_ok=True)
    rc, _ = sh(["rsync", "-a", "--delete", "--exclude", "/ios", "--exclude", "/android", "--exclude", "/.expo", "--exclude", "/dist",
                "--exclude", "/.nm-stash", "--exclude", "/.logs", "--exclude", "/.buildprobe.lock",
                "--exclude", "modules/*/android/build", "--exclude", "modules/*/android/.cxx", "--exclude", "modules/*/android/.gradle",
                f"{SRC_APP}/", f"{APP}/"], log=log)
    if rc:
        raise RuntimeError("rsync failed")
    # The app's own node_modules (packages npm could not hoist, e.g. @react-native-ai/apple since 2026-11-30) is copied
    # too: Metro bundles every adapter whether or not its package is autolinked, and fails on a missing one.
    for d in ("ios", "android", ".expo"):
        shutil.rmtree(APP / d, ignore_errors=True)
    for d in (APP / "modules").glob("*/android"):
        for sub in ("build", ".cxx", ".gradle"):
            shutil.rmtree(d / sub, ignore_errors=True)
    excl, unlinked = all_excludable()
    variants = {
        "_comment": "GENERATED by bench/tools/devlevel/buildprobe (probe copy only): `main` = the probe's packages, `native` = everything excluded.",
        "main": pkgs,
        "onnx": [],
        "native": [p for p in excl if p not in pkgs],
        "_unlinked": [p for p in unlinked if p not in pkgs],
        "_ios_exclude": {},
    }
    (APP / "variants.json").write_text(json.dumps(variants, indent=2) + "\n")
    rc, _ = sh(["node", "scripts/variant.js", "main"], cwd=APP, log=log)
    if rc:
        raise RuntimeError("variant.js failed")


def linked_natives(platform):
    res = {}
    try:
        j = json.loads(out(["npx", "expo-modules-autolinking", "resolve", "--platform", platform, "--json"], cwd=APP))
        res["expoModules"] = sorted(m["packageName"] for m in j.get("modules", []))
    except Exception as ex:  # noqa: BLE001
        res["expoModules"] = f"error: {ex}"
    try:
        j = json.loads(out(["npx", "expo-modules-autolinking", "react-native-config", "--platform", platform, "--json"], cwd=APP))
        res["reactNative"] = sorted(j.get("dependencies", {}).keys())
    except Exception as ex:  # noqa: BLE001
        res["reactNative"] = f"error: {ex}"
    return res


def versions(pkgs):
    v = {}
    for p in sorted(set(pkgs) | {"expo", "react-native"}):
        for base in (REPO / "node_modules" / p, REPO / "bench/native/mediapipe-bridge" if p == "bench-mediapipe-bridge" else None):
            if base and (base / "package.json").exists():
                v[p] = json.loads((base / "package.json").read_text()).get("version")
                break
    return v


# ---------------------------------------------------------------- clean state

def clear_metro_cache():
    tmp = Path(out(["node", "-p", "require('os').tmpdir()"]))
    removed = []
    if tmp.is_dir():
        for d in list(tmp.glob("metro-*")) + list(tmp.glob("haste-map-*")):
            shutil.rmtree(d, ignore_errors=True) if d.is_dir() else d.unlink(missing_ok=True)
            removed.append(d.name)
    return removed


def gradle_output_dirs():
    """Gradle-generated dirs of library projects outside the probe app (they are shared with bench/apps/rn)."""
    found = []
    for root in (REPO / "node_modules", REPO / "bench/native"):
        for dirpath, dirnames, _ in os.walk(root):
            p = Path(dirpath)
            if len(p.relative_to(root).parts) > 6:
                dirnames[:] = []
                continue
            is_gradle = any((p / f).exists() for f in ("build.gradle", "build.gradle.kts", "settings.gradle", "settings.gradle.kts"))
            keep = []
            for d in dirnames:
                if is_gradle and d in ("build", ".cxx", ".gradle", ".kotlin"):
                    sub = p / d
                    if d != "build" or any((sub / m).exists() for m in ("intermediates", "generated", "classes", "kotlin", "tmp", "outputs", "pluginDescriptors")):
                        found.append(sub)
                        continue
                if d in (".git", "ios", "src", "lib", "cpp", "third_party", "Frameworks", "jniLibs") or d.startswith("."):
                    continue
                keep.append(d)
            dirnames[:] = keep
    return found


def clean_gradle_outputs(log):
    """First time a dir is seen it is moved into STASH (manifest.json lists it), later probe outputs are deleted."""
    manifest_f = STASH / "manifest.json"
    manifest = json.loads(manifest_f.read_text()) if manifest_f.exists() else []
    moved = deleted = 0
    for d in gradle_output_dirs():
        rel = str(d.relative_to(REPO))
        if rel not in manifest:
            target = STASH / "dirs" / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            os.rename(d, target)
            manifest.append(rel)
            manifest_f.write_text(json.dumps(manifest, indent=1) + "\n")
            moved += 1
        else:
            shutil.rmtree(d, ignore_errors=True)
            deleted += 1
    with open(log, "a") as f:
        f.write(f"\nclean_gradle_outputs: stashed {moved}, deleted {deleted}\n")
    return {"stashed": moved, "deleted": deleted}


def restore_nm():
    """Put the stashed Gradle outputs back (the probe's own outputs at those paths are deleted first)."""
    manifest_f = STASH / "manifest.json"
    if not manifest_f.exists():
        print("restore-nm: nothing stashed")
        return
    n = 0
    for rel in json.loads(manifest_f.read_text()):
        src, dest = STASH / "dirs" / rel, REPO / rel
        if src.exists():
            shutil.rmtree(dest, ignore_errors=True)
            dest.parent.mkdir(parents=True, exist_ok=True)
            os.rename(src, dest)
            n += 1
    shutil.rmtree(STASH, ignore_errors=True)
    print(f"restore-nm: restored {n} Gradle output dir(s) into node_modules / bench/native")


# ---------------------------------------------------------------- sizes

def dir_bytes(p):
    total = 0
    for dp, _, files in os.walk(p):
        for f in files:
            fp = os.path.join(dp, f)
            if not os.path.islink(fp):
                total += os.path.getsize(fp)
    return total


def ios_sizes(app):
    s = {"app": app.name, "appBytes": dir_bytes(app)}
    exe = app / app.stem
    s["executableBytes"] = exe.stat().st_size if exe.exists() else None
    fw = app / "Frameworks"
    s["frameworksBytes"] = dir_bytes(fw) if fw.exists() else 0
    s["frameworks"] = {f.name: dir_bytes(f) if f.is_dir() else f.stat().st_size for f in sorted(fw.iterdir())} if fw.exists() else {}
    js = app / "main.jsbundle"
    s["jsBundleBytes"] = js.stat().st_size if js.exists() else None
    bundles = {b.name: dir_bytes(b) for b in sorted(app.glob("*.bundle"))}
    s["resourceBundlesBytes"] = sum(bundles.values())
    with tempfile.TemporaryDirectory(prefix="buildprobe-ipa-") as td:
        payload = Path(td) / "Payload"
        payload.mkdir()
        subprocess.run(["ditto", str(app), str(payload / app.name)], check=True)
        ipa = Path(td) / "app.ipa"
        subprocess.run(["zip", "-qry", "-X", str(ipa), "Payload"], cwd=td, check=True)
        s["ipaZipBytes"] = ipa.stat().st_size
    return s


def android_sizes(apk):
    s = {"apk": str(apk.relative_to(APP)), "apkBytes": apk.stat().st_size}
    with zipfile.ZipFile(apk) as z:
        infos = z.infolist()
        so = [i for i in infos if i.filename.startswith("lib/arm64-v8a/") and i.filename.endswith(".so")]
        s["soArm64UncompressedBytes"] = sum(i.file_size for i in so)
        s["soArm64CompressedBytes"] = sum(i.compress_size for i in so)
        s["soArm64"] = {i.filename.split("/")[-1]: i.file_size for i in sorted(so, key=lambda i: -i.file_size)}
        s["otherAbis"] = sorted({i.filename.split("/")[1] for i in infos if i.filename.startswith("lib/") and not i.filename.startswith("lib/arm64-v8a/")})
        s["dexBytes"] = sum(i.compress_size for i in infos if i.filename.endswith(".dex"))
        js = [i for i in infos if i.filename == "assets/index.android.bundle"]
        s["jsBundleBytes"] = js[0].file_size if js else None
        s["assetsCompressedBytes"] = sum(i.compress_size for i in infos if i.filename.startswith("assets/"))
    return s


# ---------------------------------------------------------------- one build

def machine():
    mem = out(["sysctl", "-n", "hw.memsize"])
    return {
        "model": out(["sysctl", "-n", "hw.model"]),
        "cpu": out(["sysctl", "-n", "machdep.cpu.brand_string"]),
        "cpuCores": out(["sysctl", "-n", "hw.ncpu"]),
        "memGB": round(int(mem) / 1e9, 1) if mem.isdigit() else mem,
        "macOS": out(["sw_vers", "-productVersion"]),
    }


def load_avg():
    up = out(["uptime"])
    m = re.search(r"load averages?: ([\d.]+),? ([\d.]+),? ([\d.]+)", up)
    return {"uptime": up, "load1": float(m.group(1)), "load5": float(m.group(2)), "load15": float(m.group(3))} if m else {"uptime": up}


COOLDOWN_LOAD = float(os.environ.get("BUILDPROBE_COOLDOWN_LOAD", "5"))
COOLDOWN_MAX_S = int(os.environ.get("BUILDPROBE_COOLDOWN_MAX_S", "240"))


def cooldown():
    """Wait (max COOLDOWN_MAX_S) until the 1-min load average is <= COOLDOWN_LOAD, so the previous build / pod install
    does not run into the timed build. Returns the seconds waited."""
    t0 = time.monotonic()
    while time.monotonic() - t0 < COOLDOWN_MAX_S:
        if load_avg().get("load1", 0) <= COOLDOWN_LOAD:
            break
        time.sleep(5)
    return round(time.monotonic() - t0, 1)


def heavy_processes():
    ps = out(["ps", "-Ao", "pcpu=,comm="])
    rows = []
    for line in ps.splitlines():
        parts = line.strip().split(None, 1)
        if len(parts) == 2:
            try:
                cpu = float(parts[0])
            except ValueError:
                continue
            if cpu >= 50:
                rows.append({"cpu": cpu, "cmd": parts[1][-80:]})
    return sorted(rows, key=lambda r: -r["cpu"])[:8]


def run_probe(pid, platform, rep=1, force=False, keep=False):
    p = probe_def(pid)
    res_file = result_path(pid, platform, rep)
    if res_file.exists() and not force:
        print(f"skip {res_file.name} (exists; --force to rebuild)")
        return json.loads(res_file.read_text()).get("exitCode", 0)
    if platform not in p["platforms"]:
        print(f"skip {pid} on {platform}: not in probe platforms")
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    LOGS.mkdir(parents=True, exist_ok=True)
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    log = LOGS / f"{pid.replace('/', '_')}.{platform}.r{rep}.{stamp}.log"
    pkgs = p["packages"]
    rec = {
        "schema": "buildprobe/1",
        "probe": pid, "platform": platform, "rep": rep, "packages": pkgs,
        "versions": versions(pkgs),
        "packageState": package_state(pkgs),
        "startedAt": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "machine": machine(),
        "loadAtStart": load_avg(),
        "seconds": {"prebuild": None, "podInstall": None, "build": None},
        "exitCode": None, "failedStage": None, "size": None,
        "log": str(log.relative_to(REPO)),
    }
    print(f"=== {datetime.datetime.now():%H:%M:%S} {pid} {platform} rep {rep}: {', '.join(pkgs) or '(no AI package)'}  log {log}", flush=True)
    stage = "sync"
    try:
        sync_copy(pkgs, log)
        rec["linkedNatives"] = linked_natives(platform)
        stage = "prebuild"
        rc, rec["seconds"]["prebuild"] = sh(["npx", "expo", "prebuild", "--clean", "--no-install", "--platform", platform], cwd=APP, log=log, timeout=1800)
        if rc:
            raise StageError(stage, rc)
        rec["clean"] = {"metroCacheRemoved": clear_metro_cache()}
        if platform == "ios":
            props = json.loads((APP / "ios/Podfile.properties.json").read_text())
            rec["iosDeploymentTarget"] = props.get("ios.deploymentTarget")
            stage = "podInstall"
            rc, rec["seconds"]["podInstall"] = sh(["pod", "install"], cwd=APP / "ios", log=log, timeout=3600)
            if rc:
                raise StageError(stage, rc)
            ws = sorted((APP / "ios").glob("*.xcworkspace"))[0]
            # `.noindex` suffix: Spotlight (mds_stores) does not index the build products while later builds run
            dd = Path(f"/tmp/buildprobe-dd-{pid.replace('/', '_').replace('@', '')}-{stamp}.noindex")
            shutil.rmtree(dd, ignore_errors=True)
            rec["toolchain"] = {"xcode": " / ".join(out(["xcodebuild", "-version"]).splitlines()), "cocoapods": out(["pod", "--version"]), "node": out(["node", "--version"])}
            rec["derivedData"] = str(dd)
            cmd = ["xcodebuild", "-workspace", str(ws), "-scheme", ws.stem, "-configuration", "Release", "-sdk", "iphoneos", "-arch", "arm64",
                   "-derivedDataPath", str(dd), "CODE_SIGNING_ALLOWED=NO", "CODE_SIGNING_REQUIRED=NO", "build"]
            rec["buildCommand"] = " ".join(cmd)
            rec["cooldownSeconds"] = cooldown()
            rec["loadBefore"] = load_avg()
            rec["heavyProcessesBefore"] = heavy_processes()
            stage = "build"
            rc, rec["seconds"]["build"] = sh(cmd, cwd=APP / "ios", log=log, timeout=BUILD_TIMEOUT)
            rec["exitCode"] = rc
            if rc:
                raise StageError(stage, rc)
            apps = sorted((dd / "Build/Products/Release-iphoneos").glob("*.app"))
            rec["size"] = ios_sizes(apps[0])
            if not keep:
                shutil.rmtree(dd, ignore_errors=True)
        else:
            andr = APP / "android"
            rec["clean"]["gradleOutputs"] = clean_gradle_outputs(log)
            wrapper = (andr / "gradle/wrapper/gradle-wrapper.properties").read_text()
            gv = re.search(r"gradle-([\d.]+)-", wrapper)
            rec["toolchain"] = {"gradle": gv.group(1) if gv else None, "java": out(["java", "-version"]) or subprocess.run(["java", "-version"], capture_output=True, text=True).stderr.splitlines()[0],
                                "node": out(["node", "--version"]), "gradleProperties": {k: v for k, v in re.findall(r"^([\w.]+)=(.*)$", (andr / "gradle.properties").read_text(), re.M) if k in ("org.gradle.jvmargs", "org.gradle.parallel", "android.enableMinifyInReleaseBuilds", "android.enableShrinkResourcesInReleaseBuilds", "expo.useLegacyPackaging")}}
            sh(["./gradlew", "--stop"], cwd=andr, log=log, timeout=300)
            sh(["pkill", "-f", "KotlinCompileDaemon"], log=log)
            cmd = ["./gradlew", "assembleRelease", "-PreactNativeArchitectures=arm64-v8a", "--no-build-cache"] + GRADLE_ARGS
            rec["buildCommand"] = " ".join(cmd)
            rec["cooldownSeconds"] = cooldown()
            rec["loadBefore"] = load_avg()
            rec["heavyProcessesBefore"] = heavy_processes()
            stage = "build"
            rc, rec["seconds"]["build"] = sh(cmd, cwd=andr, log=log, timeout=BUILD_TIMEOUT)
            rec["exitCode"] = rc
            if rc:
                raise StageError(stage, rc)
            apk = andr / "app/build/outputs/apk/release/app-release.apk"
            rec["size"] = android_sizes(apk)
            sh(["./gradlew", "--stop"], cwd=andr, log=log, timeout=300)
            if not keep:
                shutil.rmtree(andr / "app/build", ignore_errors=True)
                shutil.rmtree(andr / "build", ignore_errors=True)
        rec["exitCode"] = 0
    except StageError as ex:
        rec["failedStage"], rec["exitCode"] = ex.stage, ex.rc
        rec["logTail"] = tail(log)
    except Exception as ex:  # noqa: BLE001
        rec["failedStage"], rec["exitCode"] = stage, rec["exitCode"] or 1
        rec["error"] = repr(ex)
        rec["logTail"] = tail(log)
    rec["finishedAt"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    rec["notes"] = NOTES[platform]
    res_file.write_text(json.dumps(rec, indent=2) + "\n")
    s = rec["seconds"]
    sz = rec["size"] or {}
    print(f"=== {datetime.datetime.now():%H:%M:%S} {pid} {platform} rep {rep}: exit {rec['exitCode']}{' at ' + rec['failedStage'] if rec['failedStage'] else ''}; "
          f"prebuild {s['prebuild']} s, pods {s['podInstall']} s, build {s['build']} s; "
          f"{'ipa ' + str(sz.get('ipaZipBytes')) if platform == 'ios' else 'apk ' + str(sz.get('apkBytes'))} B -> {res_file.name}", flush=True)
    return rec["exitCode"]


class StageError(Exception):
    def __init__(self, stage, rc):
        super().__init__(f"{stage} exited {rc}")
        self.stage, self.rc = stage, rc


NOTES = {
    "ios": "Clean: fresh `expo prebuild` ios/, fresh `pod install` (not in seconds.build), empty DerivedData, Metro cache cleared. Warm: CocoaPods cache, prebuilt React Native core / Expo precompiled modules (EXPO_USE_PRECOMPILED_MODULES) and pod artifact caches in ~/Library/Caches. Unsigned arm64 device build; size.ipaZipBytes = zip of Payload/<App>.app (IPA equivalent, unsigned, no SC_Info / signature).",
    "android": "Clean: fresh `expo prebuild` android/, every Gradle output dir of library projects in node_modules / bench/native removed (build, .cxx, .gradle, .kotlin), --no-build-cache, Gradle and Kotlin daemons stopped before the build (daemon start-up included), Metro cache cleared. Warm: ~/.gradle (downloaded dependencies, transforms, wrapper), and prebuilt .so files a library extracted into its own package source dir earlier (react-native-sherpa-onnx android/src/main/jniLibs). Size = arm64-v8a-only release APK (debug-keystore signed), not an AAB.",
}


# ---------------------------------------------------------------- queue, summary

class Lock:
    def __enter__(self):
        APP.mkdir(parents=True, exist_ok=True)
        self.f = open(APP / ".buildprobe.lock", "w")
        try:
            fcntl.flock(self.f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("another buildprobe run holds bench/apps/rn-probe/.buildprobe.lock")
        return self

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


def queue(platform, probes, reps_base, force, restore):
    ids = probes or [p["id"] for p in PROBES["probes"] if platform in p["platforms"]]
    t0 = time.monotonic()
    fails = []
    print(f"=== QUEUE {platform}: {len(ids)} probe(s), base x{reps_base}", flush=True)
    for pid in ids:
        reps = reps_base if pid in ("base", "base-nitro") else 1
        for rep in range(1, reps + 1):
            rc = run_probe(pid, platform, rep=rep, force=force)
            if rc:
                fails.append(f"{pid} r{rep}")
    if platform == "android" and restore:
        restore_nm()
    summarize()
    print(f"=== QUEUE DONE {platform} in {round((time.monotonic() - t0) / 60, 1)} min; failed: {', '.join(fails) or 'none'}", flush=True)


def _stats(xs):
    xs = [x for x in xs if x is not None]
    if not xs:
        return None
    d = {"mean": round(statistics.mean(xs), 3), "n": len(xs), "values": xs}
    if len(xs) > 1:
        d.update({"min": min(xs), "max": max(xs), "stdev": round(statistics.stdev(xs), 3)})
    return d


def summarize():
    groups = {}
    for f in sorted(OUT.glob("*.json")):
        r = json.loads(f.read_text())
        groups.setdefault((r["probe"], r["platform"]), []).append(r)
    rows = {}
    for (pid, plat), rs in groups.items():
        ok = [r for r in rs if r.get("exitCode") == 0 and r.get("size")]
        size_key = "ipaZipBytes" if plat == "ios" else "apkBytes"
        row = {
            "probe": pid, "platform": plat, "packages": rs[0]["packages"], "versions": rs[0].get("versions"),
            "builds": len(rs), "ok": len(ok),
            "failed": [{"rep": r.get("rep"), "stage": r.get("failedStage"), "exitCode": r.get("exitCode"), "logTail": (r.get("logTail") or [])[-12:]} for r in rs if r.get("exitCode") != 0],
            "buildSeconds": _stats([r["seconds"]["build"] for r in ok]),
            "podInstallSeconds": _stats([r["seconds"]["podInstall"] for r in ok]) if plat == "ios" else None,
            "prebuildSeconds": _stats([r["seconds"]["prebuild"] for r in ok]),
            "sizeBytes": _stats([r["size"][size_key] for r in ok]),
            "sizeKey": size_key,
        }
        if plat == "ios":
            row["appBytes"] = _stats([r["size"]["appBytes"] for r in ok])
        else:
            row["soArm64UncompressedBytes"] = _stats([r["size"]["soArm64UncompressedBytes"] for r in ok])
        row["jsBundleBytes"] = sorted({r["size"].get("jsBundleBytes") for r in ok}) if ok else []
        rows[(pid, plat)] = row

    def delta(row, ref_id):
        ref = rows.get((ref_id, row["platform"]))
        if not ref or not ref["buildSeconds"] or not row["buildSeconds"]:
            return None
        d = {"against": ref_id,
             "buildSecondsDelta": round(row["buildSeconds"]["mean"] - ref["buildSeconds"]["mean"], 1),
             "sizeDeltaMB": round((row["sizeBytes"]["mean"] - ref["sizeBytes"]["mean"]) / 1e6, 3)}
        if row["platform"] == "ios":
            d["appDirDeltaMB"] = round((row["appBytes"]["mean"] - ref["appBytes"]["mean"]) / 1e6, 3)
        else:
            d["soArm64UncompressedDeltaMB"] = round((row["soArm64UncompressedBytes"]["mean"] - ref["soArm64UncompressedBytes"]["mean"]) / 1e6, 3)
        return d

    nitro_ids = {p["id"] for p in PROBES["probes"] if p.get("nitro")}
    result = []
    for (pid, plat), row in sorted(rows.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        row["buildTimeClean"] = row["buildSeconds"]["mean"] if row["buildSeconds"] else None
        if pid != "base":
            row["vsBase"] = delta(row, "base")
            row["appSizeDelta"] = row["vsBase"]["sizeDeltaMB"] if row["vsBase"] else None
        if pid in nitro_ids:
            row["vsBaseNitro"] = delta(row, "base-nitro")
        result.append(row)
    SUMMARY.parent.mkdir(parents=True, exist_ok=True)
    SUMMARY.write_text(json.dumps({
        "generatedAt": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "method": "bench/tools/devlevel/buildprobe/README.md",
        "units": {"seconds": "wall clock of xcodebuild / gradlew assembleRelease only", "MB": "10^6 B",
                  "ios size": "zip of Payload/<App>.app (unsigned IPA equivalent, arm64)", "android size": "arm64-v8a-only release APK"},
        "buildTimeClean": "mean clean build seconds of the probe app (absolute, includes the base app); vsBase.buildSecondsDelta is the library's share",
        "appSizeDelta": "vsBase.sizeDeltaMB (vsBaseNitro: against the base app with react-native-nitro-modules already linked)",
        "probes": result,
    }, indent=2) + "\n")
    print(f"summary: {len(result)} probe x platform rows -> {SUMMARY.relative_to(REPO)}")
    for r in result:
        vb = r.get("vsBase") or {}
        print(f"  {r['platform']:8} {r['probe']:28} ok {r['ok']}/{r['builds']}  build {r['buildTimeClean']} s  "
              f"size {round(r['sizeBytes']['mean'] / 1e6, 2) if r['sizeBytes'] else None} MB  dBuild {vb.get('buildSecondsDelta')} s  dSize {vb.get('sizeDeltaMB')} MB"
              + (f"  (vs base-nitro {r['vsBaseNitro']['sizeDeltaMB']} MB)" if r.get("vsBaseNitro") else ""))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--set", default="", help="result set: _snapshot/buildprobe-<set>/ and buildprobe-summary-<set>.json")
    ap.add_argument("--gradle-arg", action="append", default=[], help="android: extra argument of the timed Gradle build (repeatable)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    r = sub.add_parser("run")
    r.add_argument("probe")
    r.add_argument("platform", choices=["ios", "android"])
    r.add_argument("--rep", type=int, default=1)
    r.add_argument("--force", action="store_true")
    r.add_argument("--keep", action="store_true", help="keep DerivedData / android build outputs")
    q = sub.add_parser("queue")
    q.add_argument("platform", choices=["ios", "android"])
    q.add_argument("--probes", default="")
    q.add_argument("--reps-base", type=int, default=1, help="builds of base and base-nitro (rep 2+ go to <probe>.<platform>.rN.json)")
    q.add_argument("--force", action="store_true")
    q.add_argument("--no-restore", action="store_true", help="android: leave node_modules Gradle outputs of the probes in place")
    sub.add_parser("summarize")
    sub.add_parser("restore-nm")
    a = ap.parse_args()
    if a.set:
        use_set(a.set)
    GRADLE_ARGS.extend(a.gradle_arg)
    if a.cmd == "list":
        for p in PROBES["probes"]:
            print(f"{p['id']:28} {','.join(p['platforms']):12} {', '.join(p['packages']) or '-'}")
    elif a.cmd == "run":
        with Lock():
            return 1 if run_probe(a.probe, a.platform, rep=a.rep, force=a.force, keep=a.keep) else 0
    elif a.cmd == "queue":
        with Lock():
            queue(a.platform, [s for s in a.probes.split(",") if s], a.reps_base, a.force, not a.no_restore)
    elif a.cmd == "summarize":
        summarize()
    elif a.cmd == "restore-nm":
        with Lock():
            restore_nm()
    return 0


if __name__ == "__main__":
    sys.exit(main())
