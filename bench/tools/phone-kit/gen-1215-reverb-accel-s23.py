#!/usr/bin/env python3
# Reverb TTS of react-native-executorch 1.0.0 (released package) on the Galaxy S23, accelerators next to the CPU control,
# in one session: run 2026-12-15-reverb-accel-s23 (smoke and pilot in <run>-checks).
#   xnnpack  reverb-rne-xnnpack-8da8w        (CPU control)
#   vulkan   reverb-rne-vulkan-int4-et16     (the registry file of RNE 1.0.0, HF tag v0.11.1)
#   qnn      reverb-rne-qnn-vulkan-int4      (QNN backbone + Vulkan codec decoder)
# Inputs: LJ Speech 100 sentences + 20 passages of measure-2026-12-08-rne100-tts-android-reverb-xnnpack-093000, split
# into a sentence plan and a passage plan per backend (passages fail on Vulkan and QNN, so they run last).
# Variant main. Run from the repository root.
import json, os
R = 'bench/results/runs/'; RUN = '2026-12-15-reverb-accel-s23'; T = '130000'; ADAPTER = 'react-native-executorch/tts-reverb'
src = json.load(open(R + '2026-12-07-rne-100/plans/measure-2026-12-08-rne100-tts-android-reverb-xnnpack-093000.json'))
ins = src['steps'][0]['inputs']; short = [i for i in ins if '..' not in i['id']]; passages = [i for i in ins if '..' in i['id']]
assert len(short) == 100 and len(passages) == 20
MODELS = [('xnnpack', 'reverb-rne-xnnpack-8da8w'), ('vulkan', 'reverb-rne-vulkan-int4-et16'), ('qnn', 'reverb-rne-qnn-vulkan-int4')]
SM = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
def emit(run, pid, mode, desc, model, inputs):
    os.makedirs(R + run + '/plans', exist_ok=True)
    d = {'schemaVersion': '1.0.0', 'planId': pid, 'mode': mode, 'description': desc, 'createdAt': '2026-12-15T13:00:00+01:00', 'settings': SM if mode == 'smoke' else src['settings'],
         'steps': [{'adapterId': ADAPTER, 'modelId': model, 'inputs': inputs}]}
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, pid), 'w'), indent=1, ensure_ascii=False); return pid
checks, full_short, full_pass = [], [], []
for key, model in MODELS:
    what = 'Reverb TTS, RNE 1.0.0, Galaxy S23, %s (%s)' % (key, model)
    checks.append(emit(RUN + '-checks', 'smoke-2026-12-15-reverb-accel-%s-%s' % (key, T), 'smoke', 'Smoke: ' + what, model, [{'id': 'smoke', 'payload': {'smoke': True}}]))
    checks.append(emit(RUN + '-checks', 'measure-2026-12-15-reverb-accel-pilot-%s-%s' % (key, T), 'measure', 'Pilot (3 sentences + 1 passage): ' + what, model, short[:3] + passages[:1]))
    full_short.append(emit(RUN, 'measure-2026-12-15-reverb-accel-short-%s-%s' % (key, T), 'measure', 'LJ Speech 100 sentences: ' + what, model, short))
    full_pass.append(emit(RUN, 'measure-2026-12-15-reverb-accel-passages-%s-%s' % (key, T), 'measure', 'LJ Speech 20 passages: ' + what, model, passages))
open(R + RUN + '-checks/plans/order-s23.txt', 'w').write(''.join('main %s\n' % i for i in checks))
open(R + RUN + '/plans/order-s23.txt', 'w').write(''.join('main %s\n' % i for i in full_short + full_pass))
print(checks, full_short + full_pass)
