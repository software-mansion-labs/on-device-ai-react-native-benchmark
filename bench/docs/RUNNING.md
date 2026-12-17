# Running it

What can be run, from what needs nothing but a clone to what needs a phone. Each level names its own requirements;
the details are in the README of the tool.

| Level | Needs | Gives |
|---|---|---|
| 1. Checks and tables | Python 3.12 (through `uv`), Node 22 | Tests of the tools, the index of results, regenerated reports |
| 2. Rescoring | Level 1 + the datasets (about 4 GB, fetched by script) | `scores.json` recomputed from the stored outputs |
| 3. Smoke runs | Xcode or the Android SDK, a simulator or emulator | A check that an adapter works; never a result |
| 4. Measurements | An iPhone or Android phone on a cable, signing for iOS | New result files |

Run commands from the repository root unless a block starts with `cd`. Python is always started with `-I`.

## 1. Checks and tables (no device, no datasets)

```sh
make setup        # Python venvs of the report and scoring tools (uv), nltk data for IFEval, npm install
make test         # all test suites
make index-check  # the index files match the result files (about 3 minutes)
make check        # test + index-check
```

What `make test` runs, to run one suite alone:

| Suite | Command | Tests |
|---|---|---|
| Report | `cd bench/tools/report && .venv/bin/python -I -m pytest -q` | aggregation, statistics, charts, index |
| Scoring | `cd bench/tools/scoring && .venv/bin/python -I -m pytest -q` | every scorer on synthetic outputs; the tests on real datasets are skipped when the datasets are not fetched |
| Driver | `bench/tools/scoring/.venv/bin/python -I -m pytest -q bench/tools/driver/tests` | plan handling, journals, log filter; no device |
| Developer-level data | `cd bench/tools/devlevel && ../report/.venv/bin/python -I validate.py` | every data file against its schema |
| Harness | `npm run harness:test` | timer, plan expansion, result writer |
| Vision pre/post | `npm run vision:test` | image pre- and post-processing |
| Types | `npm run rn -- typecheck` | the app and its adapters |

Regenerate derived files:

```sh
make index                                             # bench/results/summary.csv, plans.csv, index.json
cd bench/tools/report
.venv/bin/python -I report.py build --runs ../../results/runs/<run> --out /tmp/report   # tables and charts of one run
cd ../devlevel && ../report/.venv/bin/python -I render.py                               # developer-level tables
```

`report.py build` without `--out` writes into `<run>/report/`. Use `--out` unless you mean to replace the committed
report.

## 2. Rescoring (datasets needed)

```sh
cd bench/data/datasets
python3 -m venv .venv && .venv/bin/python -I -m pip install -r requirements.txt
.venv/bin/python -I scripts/download.py all        # ObjectNet needs OBJECTNET_ACCEPT_LICENSE=1 (3.6 GB)
.venv/bin/python -I scripts/verify.py all
cd ../../tools/scoring
.venv/bin/python -I score.py all --runs ../../results/runs/<run> --out /tmp/scores.json
```

The datasets keep their own licences ([`../data/datasets/README.md`](../data/datasets/README.md)); they are fetched,
never redistributed. Text, tool-calling, structured-output, speech-to-text, vision and OCR scores are recomputed from
the outputs stored in the result files. Text-to-speech and retrieval scores need the synthesized audio and the
embedding vectors, which are not in the repository: those scores can only be read from the committed `scores.json`.
The text-to-speech scorer also needs its own models (`requirements-tts.txt`, about 4.5 GB of weights).

For a run whose plans differ only in options, score each plan alone:
`python3 -I bench/tools/phone-kit/score-by-plan.py <run>`.

## 3. The app on a simulator or emulator

Requirements: Node 22.13 or newer (`nvm use`), Xcode 27 with CocoaPods 1.17 for iOS, the Android SDK and NDK with
JDK 25 for Android.

```sh
npm install
cd bench/apps/rn
npm run prebuild:main          # variant main; also onnx, native, ra
npm run ios:main               # debug build on the booted simulator
npm run android:main
```

The app is built in four variants because some libraries cannot share a binary: `main`, `onnx`, `native`, `ra`
(`bench/apps/rn/variants.json`; which library is where: [`../README.md`](../README.md)). Each library's log in
[`tools/`](tools) records what works on the simulator and the emulator; several libraries run on a phone only.

## 4. A measurement on a phone

1. Build a variant in release and install it: `npm run ios:main:release` / `npm run android:main:release` in
   `bench/apps/rn` ([`../README.md`](../README.md); for long unattended queues the scripts in
   [`../tools/phone-kit`](../tools/phone-kit)). iOS needs a signing team: `BENCH_APPLE_TEAM` in
   `bench/tools/phone-kit/local.env`.
2. Put the ids of your devices in `bench/tools/driver/devices.local.json`
   ([`../tools/driver/README.md`](../tools/driver/README.md)); `devices.json` holds placeholders.
3. Take a plan from a run's `plans/` directory, or generate one with
   [`../tools/plans`](../tools/plans) (`genplan.py`, needs the datasets).
4. Run it and score it:

```sh
python3 -I bench/tools/driver/driver.py devices --models
python3 -I bench/tools/driver/driver.py seed-data galaxy-s23 main <plan.json>      # dataset files the plan needs
python3 -I bench/tools/driver/driver.py run galaxy-s23 main <plan.json> --out bench/results/runs/<run>/android-galaxy-s23 --log-dir bench/results/runs/<run>/device-logs
cd bench/tools/scoring && .venv/bin/python -I score.py all --runs ../../results/runs/<run>
```

The driver checks the thermal state, pushes the plan, launches the app, waits, pulls the results and validates them
against the schema. Models are downloaded by the app from the URLs in the manifest, or pushed from the Mac with
`driver.py seed`.

A new measurement goes into a new run directory; existing result files are not overwritten. After adding a run, run
`make index` and add the run to the table in [`../results/README.md`](../results/README.md).

### What needs a person

- A physical phone, unlocked, on a cable and on a charger; a signing identity for iOS.
- Accepting dataset licences (ObjectNet) and model licences on the hosting sites.
- Reproducing a specific row: use the same phone model, the pinned library version (`toolVersion`), the model file
  with the SHA-256 from the manifest and the plan file of that row. Expect the timing to differ on another unit.
