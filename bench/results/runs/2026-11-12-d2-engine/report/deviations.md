# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (0 of 966 results incl. 126 warm-ups; 0 of the failures are warm-ups; 0 systems: adapter x model x backend x phone)

None.

## 2. Driver incidents (19 driver log(s))

Plans that did not finish normally (result files / expected as logged in `plan-finished`):

| Log | Target | Plan | Status | Results / expected (driver log) |
|---|---|---|---|---|
| driver-log-2026-11-13-07-52-21.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-rnai-141903 | stalled | 37 / 92 |
| driver-log-2026-11-12-14-37-24.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-llamarn-141903 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-12-17-52-21.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-llamarn-q4km-163758 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-12-19-05-31.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-rnai-141903 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-13-14-45-18.jsonl | galaxy-s23 | measure-2026-11-13-d2-gemma-android-litert-cpu-131349 | no `plan-finished` (driver stopped early or still running) | – |

| Log | Event | Target | Plan | Detail |
|---|---|---|---|---|
| driver-log-2026-11-12-14-37-24.jsonl | background | galaxy-s23 | measure-2026-11-12-d2-engine-android-llamarn-141903 | after 2397.3 s |
| driver-log-2026-11-13-07-52-21.jsonl | stalled | galaxy-s23 | measure-2026-11-12-d2-engine-android-rnai-141903 | no new result (37/92 results, idle 900.1 s) |
| driver-log-2026-11-13-09-46-31.jsonl | background | galaxy-s23 | measure-2026-11-12-d2-engine-android-runanywhere-141904 | after 780.5 s |

## 3. Thermal gate

19 gated block(s); 3 waited.

| Log | Target | Block | Waited (s) | Polls | Max battery °C | Max thermal status | iOS state | Timed out |
|---|---|---|---|---|---|---|---|---|
| driver-log-2026-11-12-14-37-24.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-llamarn-141903 | 200 | 13 | 41.3 | 1 | – | no |
| driver-log-2026-11-12-16-38-38.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-llamarn-q40-163757 | 448 | 29 | 42.9 | 2 | – | no |
| driver-log-2026-11-12-17-52-21.jsonl | galaxy-s23 | measure-2026-11-12-d2-engine-android-llamarn-q4km-163758 | 216 | 15 | 44.6 | 3 | – | no |

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-12-16-38-38.jsonl measure-2026-11-12-d2-engine-android-llamarn-q40-163757: {'start': 'none', 'end': 'severe'}
- driver-log-2026-11-12-17-56-13.jsonl measure-2026-11-12-d2-engine-android-llamarn-q4km-163758: {'start': 'light', 'end': 'severe'}
- driver-log-2026-11-13-07-52-21.jsonl measure-2026-11-12-d2-engine-android-rnai-141903: {'start': 'none'}
- driver-log-2026-11-13-08-10-16.jsonl measure-2026-11-12-d2-engine-android-rnai-141903: {'start': 'light', 'end': 'severe'}
- driver-log-2026-11-13-09-46-31.jsonl measure-2026-11-12-d2-engine-android-runanywhere-141904: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-13-10-40-38.jsonl measure-2026-11-12-d2-engine-android-litert-cpu-143910: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-13-11-35-44.jsonl measure-2026-11-12-d2-engine-android-litert-gpu-143910: {'start': 'severe', 'end': 'critical'}
- driver-log-2026-11-13-19-12-49.jsonl measure-2026-11-13-d2-gemma-android-litert-cpu-131349: {'start': 'none', 'end': 'severe'}
- driver-log-2026-11-13-19-36-47.jsonl measure-2026-11-13-d2-gemma-android-litert-gpu-131349: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-12-14-37-28.jsonl measure-2026-11-12-d2-engine-ios-llamarn-141904: {'start': 'nominal', 'end': 'serious'}
- driver-log-2026-11-12-15-23-20.jsonl measure-2026-11-12-d2-engine-ios-rnai-141905: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-12-16-05-25.jsonl measure-2026-11-12-d2-engine-ios-litert-cpu-143910: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-12-16-41-38.jsonl measure-2026-11-12-d2-engine-ios-litert-gpu-143911: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-13-13-57-09.jsonl measure-2026-11-13-d2-gemma-ios-litert-cpu-131348: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-13-14-12-30.jsonl measure-2026-11-13-d2-gemma-ios-litert-gpu-131348: {'start': 'serious', 'end': 'serious'}

## 4. Steps that did not run

- measure-2026-11-12-d2-engine-android-rnai-141903: 37 of 92 expected results (driver log)

## 5. Quality bars not met (plan section 6)

No `scores.json`: quality not scored.

## 6. Measurement gaps

None.
