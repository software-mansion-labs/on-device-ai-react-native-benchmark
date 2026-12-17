#!/usr/bin/env python3
# Stage 3 of closing the coverage-table gaps (2026-12-14): MediaPipe Object Detector (mediapipe/vision-detect) through
# bench-mediapipe-bridge, COCO val2017 (the 500 images of the D3 3.7 detection plans), run 2026-12-14-mediapipe-detect.
# Model: EfficientDet-Lite0, the model the MediaPipe guide recommends, float32 and int8, each on the CPU and GPU delegate.
# Score threshold 0.001 and 100 results per image (adapter defaults, as the other detectors in measure mode).
# Smoke and pilot (10 images) go to <run>-checks. Variant native. Run from the repository root.
import json, os
R = 'bench/results/runs/'; RUN = '2026-12-14-mediapipe-detect'; T = '150000'; SRC = R + '2026-11-24-thermal-d3/plans/'
ADAPTER = 'mediapipe/vision-detect'
SM = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
def emit(run, d):
    os.makedirs(R + run + '/plans', exist_ok=True)
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, d['planId']), 'w'), indent=1, ensure_ascii=False); return d['planId']
orders = {}
for plat, src in [('ios', 'measure-2026-11-25-thermal-d3-coco-ios-ort-yolo-cpu-013500'), ('android', 'measure-2026-11-26-thermal-d3-coco-android-ort-yolo-cpu-131500')]:
    d = json.load(open(SRC + src + '.json')); ins = d['steps'][0]['inputs']; assert len(ins) == 500 and all(i['dataset'] == 'coco' for i in ins)
    t = 'ios' if plat == 'ios' else 's23'
    for quant in ('fp32', 'int8'):
        for backend in ('cpu', 'gpu'):
            model = 'efficientdet-lite0-mediapipe-' + quant; key = '%s-%s' % (quant, backend)
            what = '%s, EfficientDet-Lite0 %s, delegate %s, %s' % (ADAPTER, quant, backend, plat)
            def plan(pid, mode, desc, inputs):
                e = json.loads(json.dumps(d)); e.update(planId=pid, mode=mode, description=desc, createdAt='2026-12-14T15:00:00+01:00')
                if mode == 'smoke': e['settings'] = SM
                e['steps'] = [{'adapterId': ADAPTER, 'modelId': model, 'backend': backend, 'inputs': inputs}]; return e
            sm = emit(RUN + '-checks', plan('smoke-2026-12-14-mpdetect-%s-%s-%s' % (plat, key, T), 'smoke', 'Smoke: ' + what, [{'id': 'smoke', 'payload': {'smoke': True}}]))
            pi = emit(RUN + '-checks', plan('measure-2026-12-14-mpdetect-pilot-%s-%s-%s' % (plat, key, T), 'measure', 'Pilot (10 COCO images): ' + what, ins[:10]))
            fu = emit(RUN, plan('measure-2026-12-14-mpdetect-coco-%s-%s-%s' % (plat, key, T), 'measure', 'COCO val2017, 500 images: %s | inputs and settings of %s' % (what, src), ins))
            orders.setdefault((RUN + '-checks', 'order-%s.txt' % t), []).extend([sm, pi]); orders.setdefault((RUN, 'order-%s.txt' % t), []).append(fu)
for (run, name), ids in orders.items():
    open('%s%s/plans/%s' % (R, run, name), 'w').write(''.join('native %s\n' % i for i in ids)); print(run, name, len(ids))
