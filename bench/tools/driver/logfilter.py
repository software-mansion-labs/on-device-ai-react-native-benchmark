#!/usr/bin/env python3
"""Reduce a full `adb logcat -d` dump to the lines of the bench app.

A full dump of a phone in daily use carries lines of every other app (mail accounts, calendar entries,
notifications), so the files kept under `bench/results/runs/*/device-logs/` hold only:

- every line logged by a process of the bench app (`com.swmansion.bench*`): JS logs, the native libraries of the
  measured packages (ExecuTorch, QNN, llama.cpp, LiteRT, ONNX Runtime, sherpa-onnx, MediaPipe) and crash output;
- lines of a few system tags that name the bench app (process start and kill, freezer, low-memory killer, adbd);
- native crash dumps (`DEBUG`) of the bench app;
- the `--------- beginning of ...` buffer markers.

Process ids come from `ActivityManager: Start proc <pid>:<package>/...`; a process that was already running when the
buffer starts is recognised by its `ReactNativeJS` lines. A pid stops counting once Android starts another package
under it.

Usage: logfilter.py <file>...            rewrite the files in place, print kept / total lines per file
       logfilter.py --check <file>...    print the same counts, change nothing
"""
import re
import sys

APP_PREFIX = b"com.swmansion.bench"
LINE = re.compile(rb"^\d\d-\d\d \d\d:\d\d:\d\d\.\d+ +(\d+) +\d+ [VDIWEF] (.*?) *: ")
START = re.compile(rb"Start proc (\d+):([\w.]+)/")
# System tags whose lines are kept when they name the bench app.
MENTION_TAGS = {
    b"ActivityManager", b"ActivityTaskManager", b"FreecessHandler", b"FreecessController", b"lmkd",
    b"lowmemorykiller", b"Zygote", b"adbd", b"DEBUG", b"libprocessgroup", b"am_kill", b"am_proc_died",
}


def filter_lines(lines):
    """Yield the kept lines of a logcat dump given as a list of bytes lines."""
    first_js, first_start = {}, {}
    for n, line in enumerate(lines):
        m = LINE.match(line)
        if not m:
            continue
        if m.group(2) == b"ReactNativeJS":
            first_js.setdefault(m.group(1), n)
        elif m.group(2) == b"ActivityManager":
            s = START.search(line)
            if s:
                first_start.setdefault(s.group(1), n)
    # Running before the buffer starts: JS lines seen before any process start under that pid.
    pids = {p for p, n in first_js.items() if n < first_start.get(p, len(lines))}
    for line in lines:
        m = LINE.match(line)
        if not m:
            if line.startswith(b"--------- beginning of"):
                yield line
            continue
        pid, tag = m.group(1), m.group(2)
        if tag == b"ActivityManager":
            s = START.search(line)
            if s:
                if s.group(2).startswith(APP_PREFIX):
                    pids.add(s.group(1))
                else:
                    pids.discard(s.group(1))
        if pid in pids:
            yield line
        elif tag in MENTION_TAGS and APP_PREFIX in line:
            if tag == b"DEBUG":
                pids.add(pid)  # crash_dump process: keep the rest of this crash report
            yield line


def filter_bytes(data: bytes) -> bytes:
    return b"".join(filter_lines(data.splitlines(keepends=True)))


def main(argv):
    check = argv[:1] == ["--check"]
    files = argv[1:] if check else argv
    if not files:
        sys.exit(__doc__)
    for path in files:
        with open(path, "rb") as f:
            data = f.read()
        out = filter_bytes(data)
        if not check:
            with open(path, "wb") as f:
                f.write(out)
        print(f"{out.count(10)}/{data.count(10)} lines, {len(out)}/{len(data)} bytes  {path}")


if __name__ == "__main__":
    main(sys.argv[1:])
