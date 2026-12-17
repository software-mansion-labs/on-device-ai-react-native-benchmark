# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (0 of 800 results incl. 0 warm-ups; 0 of the failures are warm-ups; 0 systems: adapter x model x backend x phone)

None.

## 2. Driver incidents (4 driver log(s))

No adapter-crash / stalled / disconnected / driver-error / gate-timeout / background / locked events.

## 3. Thermal gate

4 gated block(s); 0 waited.

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-19-18-13-58.jsonl measure-2026-11-19-d3-vlm-android-litert-cpu-173820: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-19-18-52-27.jsonl measure-2026-11-19-d3-vlm-android-litert-gpu-173820: {'start': 'severe', 'end': 'severe'}
- driver-log-2026-11-19-18-24-04.jsonl measure-2026-11-19-d3-vlm-ios-litert-cpu-173821: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-19-18-37-54.jsonl measure-2026-11-19-d3-vlm-ios-litert-gpu-173821: {'start': 'serious', 'end': 'serious'}

## 4. Steps that did not run

Every plan delivered its results.

## 5. Quality bars not met (plan section 6)

Every scored system meets every bar.

## 6. Measurement gaps

| Gap | System (phone · adapter · model · backend) / plan | Count | Detail |
|---|---|---|---|
| `finishReason` null | SM-S911B · react-native-litert-lm/vlm · gemma-4-e2b-it-litertlm · cpu | 200 of 200 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | SM-S911B · react-native-litert-lm/vlm · gemma-4-e2b-it-litertlm · gpu (opencl) | 200 of 200 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | iPhone 17 · react-native-litert-lm/vlm · gemma-4-e2b-it-litertlm · cpu | 200 of 200 results without error (incl. warm-ups) | `output.finishReason` missing or null |
| `finishReason` null | iPhone 17 · react-native-litert-lm/vlm · gemma-4-e2b-it-litertlm · gpu (opencl) | 200 of 200 results without error (incl. warm-ups) | `output.finishReason` missing or null |
