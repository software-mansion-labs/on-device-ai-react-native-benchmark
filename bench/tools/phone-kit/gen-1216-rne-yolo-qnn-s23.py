#!/usr/bin/env python3
# YOLO26n 640 of react-native-executorch 1.0.0 on QNN (Hexagon v73) on the Galaxy S23, with the XNNPACK int8 and Vulkan
# fp16 rows repeated in the same session: run 2026-12-16-rne-yolo-qnn-s23 (smoke and pilot in <run>-checks).
# Inputs and settings: the 500 COCO val2017 images of measure-2026-12-08-rne100-coco-android-yolo-xnnpack-093000.
# Variant main. Run from the repository root.
import json, os
R = 'bench/results/runs/'; RUN = '2026-12-16-rne-yolo-qnn-s23'; T = '113000'; ADAPTER = 'react-native-executorch/vision-yolo'
src = json.load(open(R + '2026-12-07-rne-100/plans/measure-2026-12-08-rne100-coco-android-yolo-xnnpack-093000.json'))
ins = src['steps'][0]['inputs']; assert len(ins) == 500
MODELS = [('xnnpack', 'yolo26n-640-rne-xnnpack-int8'), ('qnn', 'yolo26n-640-rne-qnn-fp16'), ('vulkan', 'yolo26n-640-rne-vulkan-fp16')]
SM = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
def emit(run, pid, mode, desc, model, inputs):
    os.makedirs(R + run + '/plans', exist_ok=True)
    d = {'schemaVersion': '1.0.0', 'planId': pid, 'mode': mode, 'description': desc, 'createdAt': '2026-12-16T11:30:00+01:00', 'settings': SM if mode == 'smoke' else src['settings'],
         'steps': [{'adapterId': ADAPTER, 'modelId': model, 'inputs': inputs}]}
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, pid), 'w'), indent=1, ensure_ascii=False); return pid
checks, full = [], []
for key, model in MODELS:
    what = 'YOLO26n 640, RNE 1.0.0, Galaxy S23, %s (%s)' % (key, model)
    if key == 'qnn':
        checks.append(emit(RUN + '-checks', 'smoke-2026-12-16-yolo-qnn-%s-%s' % (key, T), 'smoke', 'Smoke: ' + what, model, [{'id': 'smoke', 'payload': {'smoke': True}}]))
        checks.append(emit(RUN + '-checks', 'measure-2026-12-16-yolo-qnn-pilot-%s-%s' % (key, T), 'measure', 'Pilot (10 COCO images): ' + what, model, ins[:10]))
    full.append(emit(RUN, 'measure-2026-12-16-yolo-qnn-coco-%s-%s' % (key, T), 'measure', 'COCO val2017, 500 images: ' + what, model, ins))
open(R + RUN + '-checks/plans/order-s23.txt', 'w').write(''.join('main %s\n' % i for i in checks))
open(R + RUN + '/plans/order-s23.txt', 'w').write(''.join('main %s\n' % i for i in full))
print(checks, full)
