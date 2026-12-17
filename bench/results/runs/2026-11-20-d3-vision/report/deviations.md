# Deviations

Every result with an error or a failed sanity check (warm-ups included; they never enter the latency statistics), every driver incident, thermal gate waits, steps that did not run, quality bars not met and measurement gaps (plan section 7, step 8). Nothing listed here is removed from the tables or charts.

## 1. Failed results (0 of 14900 results incl. 0 warm-ups; 0 of the failures are warm-ups; 0 systems: adapter x model x backend x phone)

None.

## 2. Driver incidents (35 driver log(s))

Plans that did not finish normally (result files / expected as logged in `plan-finished`):

| Log | Target | Plan | Status | Results / expected (driver log) |
|---|---|---|---|---|
| driver-log-2026-11-20-13-23-31.jsonl | galaxy-s23 | measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp16-cpu-112740 | no `plan-finished` (driver stopped early or still running) | – |
| driver-log-2026-11-20-13-23-56.jsonl | iphone-17 | measure-2026-11-20-d3-vision-ios-aikit-labels-112737 | no `plan-finished` (driver stopped early or still running) | – |

No adapter-crash / stalled / disconnected / driver-error / gate-timeout / background / locked events.

## 3. Thermal gate

35 gated block(s); 0 waited.

App-reported thermal state per plan (`thermal.json`):

- driver-log-2026-11-20-12-15-37.jsonl measure-2026-11-20-d3-vision-android-ort-yolo-cpu-112738: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-12-20-44.jsonl measure-2026-11-20-d3-vision-android-ort-rfdetr-cpu-112738: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-12-29-25.jsonl measure-2026-11-20-d3-vision-android-ort-yolo-xnnpack-112739: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-12-35-40.jsonl measure-2026-11-20-d3-vision-android-ort-rfdetr-xnnpack-112739: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-12-47-33.jsonl measure-2026-11-20-d3-vision-android-tfl-yolo-fp32-cpu-112739: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-12-53-10.jsonl measure-2026-11-20-d3-vision-android-tfl-yolo-fp32-gpu-112739: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-12-58-47.jsonl measure-2026-11-20-d3-vision-android-tfl-yolo-int8-cpu-112739: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-04-17.jsonl measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp32-cpu-112740: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-28-19.jsonl measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp16-cpu-112740-2026-11-20-13-28-19: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-47-03.jsonl measure-2026-11-20-d3-vision-android-mp-face-cpu-112738-2026-11-20-13-47-03: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-47-42.jsonl measure-2026-11-20-d3-vision-android-mp-face-gpu-112738-2026-11-20-13-47-42: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-48-19.jsonl measure-2026-11-20-d3-vision-android-aikit-faces-112740-2026-11-20-13-48-19: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-49-25.jsonl measure-2026-11-20-d3-vision-android-aikit-ocr-textocr-112740-2026-11-20-13-49-25: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-50-11.jsonl measure-2026-11-20-d3-vision-android-aikit-ocr-doclaynet-112740-2026-11-20-13-50-11: {'start': 'moderate', 'end': 'moderate'}
- driver-log-2026-11-20-13-53-05.jsonl measure-2026-11-20-d3-vision-android-aikit-labels-112741-2026-11-20-13-53-05: {'start': 'light', 'end': 'light'}
- driver-log-2026-11-20-11-59-10.jsonl measure-2026-11-20-d3-vision-ios-ort-yolo-cpu-112633: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-20-12-03-43.jsonl measure-2026-11-20-d3-vision-ios-ort-rfdetr-cpu-112633: {'start': 'fair', 'end': 'serious'}
- driver-log-2026-11-20-12-09-28.jsonl measure-2026-11-20-d3-vision-ios-ort-yolo-coreml-112633: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-20-12-13-38.jsonl measure-2026-11-20-d3-vision-ios-ort-rfdetr-coreml-112634: {'start': 'fair', 'end': 'serious'}
- driver-log-2026-11-20-12-19-04.jsonl measure-2026-11-20-d3-vision-ios-tfl-yolo-fp32-cpu-112634: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-20-12-23-51.jsonl measure-2026-11-20-d3-vision-ios-tfl-yolo-fp32-coreml-112634: {'start': 'serious', 'end': 'serious'}
- driver-log-2026-11-20-12-29-17.jsonl measure-2026-11-20-d3-vision-ios-tfl-yolo-int8-cpu-112634: {'start': 'serious', 'end': 'fair'}
- driver-log-2026-11-20-12-33-45.jsonl measure-2026-11-20-d3-vision-ios-tfl-yolo-int8-coreml-112634: {'start': 'fair', 'end': 'fair'}
- driver-log-2026-11-20-12-38-48.jsonl measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp32-cpu-112635: {'start': 'fair', 'end': 'fair'}
- driver-log-2026-11-20-12-46-52.jsonl measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp32-coreml-112635: {'start': 'fair', 'end': 'serious'}
- driver-log-2026-11-20-12-55-09.jsonl measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp16-cpu-112635: {'start': 'fair', 'end': 'serious'}
- driver-log-2026-11-20-13-03-18.jsonl measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp16-coreml-112635: {'start': 'fair', 'end': 'serious'}
- driver-log-2026-11-20-13-12-23.jsonl measure-2026-11-20-d3-vision-ios-mp-face-cpu-112633: {'start': 'fair', 'end': 'fair'}
- driver-log-2026-11-20-13-13-33.jsonl measure-2026-11-20-d3-vision-ios-mp-face-gpu-112633: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-20-13-14-44.jsonl measure-2026-11-20-d3-vision-ios-aikit-faces-112635: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-20-13-16-24.jsonl measure-2026-11-20-d3-vision-ios-aikit-ocr-textocr-112636: {'start': 'nominal', 'end': 'nominal'}
- driver-log-2026-11-20-13-17-53.jsonl measure-2026-11-20-d3-vision-ios-aikit-ocr-doclaynet-112636: {'start': 'nominal', 'end': 'fair'}
- driver-log-2026-11-20-13-28-19.jsonl measure-2026-11-20-d3-vision-ios-aikit-labels-112737-2026-11-20-13-28-19: {'start': 'nominal', 'end': 'nominal'}

## 4. Steps that did not run

- measure-2026-11-20-d3-vision-android-ort-yolo-cpu-112738: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-ort-yolo-cpu-112738.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-ort-rfdetr-cpu-112738: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-ort-rfdetr-cpu-112738.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-ort-yolo-xnnpack-112739: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-ort-yolo-xnnpack-112739.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-ort-rfdetr-xnnpack-112739: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-ort-rfdetr-xnnpack-112739.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-tfl-yolo-fp32-cpu-112739: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-tfl-yolo-fp32-cpu-112739.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-tfl-yolo-fp32-gpu-112739: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-tfl-yolo-fp32-gpu-112739.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-tfl-yolo-int8-cpu-112739: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-tfl-yolo-int8-cpu-112739.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp32-cpu-112740: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp32-cpu-112740.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp16-cpu-112740-2026-11-20-13-28-19: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-tfl-rfdetr-fp16-cpu-112740.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-mp-face-cpu-112738-2026-11-20-13-47-03: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-mp-face-cpu-112738.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-mp-face-gpu-112738-2026-11-20-13-47-42: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-mp-face-gpu-112738.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-aikit-faces-112740-2026-11-20-13-48-19: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-aikit-faces-112740.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-aikit-ocr-textocr-112740-2026-11-20-13-49-25: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-aikit-ocr-textocr-112740.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-aikit-ocr-doclaynet-112740-2026-11-20-13-50-11: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-aikit-ocr-doclaynet-112740.json` not found, steps not listed
- measure-2026-11-20-d3-vision-android-aikit-labels-112741-2026-11-20-13-53-05: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-android-aikit-labels-112741.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-ort-yolo-cpu-112633: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-ort-yolo-cpu-112633.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-ort-rfdetr-cpu-112633: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-ort-rfdetr-cpu-112633.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-ort-yolo-coreml-112633: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-ort-yolo-coreml-112633.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-ort-rfdetr-coreml-112634: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-ort-rfdetr-coreml-112634.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-yolo-fp32-cpu-112634: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-yolo-fp32-cpu-112634.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-yolo-fp32-coreml-112634: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-yolo-fp32-coreml-112634.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-yolo-int8-cpu-112634: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-yolo-int8-cpu-112634.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-yolo-int8-coreml-112634: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-yolo-int8-coreml-112634.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp32-cpu-112635: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp32-cpu-112635.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp32-coreml-112635: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp32-coreml-112635.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp16-cpu-112635: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp16-cpu-112635.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp16-coreml-112635: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-tfl-rfdetr-fp16-coreml-112635.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-mp-face-cpu-112633: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-mp-face-cpu-112633.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-mp-face-gpu-112633: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-mp-face-gpu-112633.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-aikit-faces-112635: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-aikit-faces-112635.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-aikit-ocr-textocr-112636: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-aikit-ocr-textocr-112636.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-aikit-ocr-doclaynet-112636: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-aikit-ocr-doclaynet-112636.json` not found, steps not listed
- measure-2026-11-20-d3-vision-ios-aikit-labels-112737-2026-11-20-13-28-19: plan file `/path/to/on-device-ai-comparison/bench/results/runs/2026-11-20-d3-vision/plans/measure-2026-11-20-d3-vision-ios-aikit-labels-112737.json` not found, steps not listed
Every plan delivered its results.

## 5. Quality bars not met (plan section 6)

Every scored system meets every bar.

## 6. Measurement gaps

None.
