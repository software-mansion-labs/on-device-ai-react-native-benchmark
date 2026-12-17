#!/usr/bin/env python3
# Stage 2 of closing the coverage-table gaps (2026-12-14): RunAnywhere 0.20.27.
#   run 2026-12-14-runanywhere-ios   (2b): what RunAnywhere has on the Galaxy S23, repeated on the iPhone 17 in the iOS binary of
#       its own (variant `ra`): engine (4 rounds), chat-latency, GSM8K, IFEval, BFCL 100, STT (LibriSpeech, FLEURS, long-form),
#       TTS. Plans are the S23 plans of 2026-11-24-thermal-d3 / -thermal-engine with new ids; inputs and settings unchanged.
#   run 2026-12-14-runanywhere-gaps  (2c): the three tasks RunAnywhere had no row for, on both phones: structured output
#       (generateStructured, validationOnly = SDK default, and repair), embeddings (ONNX all-MiniLM-L6-v2, SciFact),
#       photo questions (Gemma 4 E2B GGUF, TextVQA 200). Inputs from the llama.rn / LiteRT-LM plans of 2026-11-24-thermal-d3.
# Smoke and pilot plans go to <run>-checks. Android = variant main, iOS = variant ra. Run from the repository root.
import json, os
R = 'bench/results/runs/'; T = '130000'; D3 = R + '2026-11-24-thermal-d3/plans/'; ENG = R + '2026-11-24-thermal-engine/plans/'
def load(p): return json.load(open(p))
def emit(run, d):
    os.makedirs(R + run + '/plans', exist_ok=True)
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, d['planId']), 'w'), indent=1, ensure_ascii=False); return d['planId']
orders = {}
SMOKE_IN = [{'id': 'smoke', 'payload': {'smoke': True}}]  # the adapter's own smoke input and sanity check
def add(run, name, variant, pid): orders.setdefault((run, name), []).append('%s %s\n' % (variant, pid))
def derive(src, pid, desc, mode=None, inputs=None, step=None):
    d = json.loads(json.dumps(src)); d['planId'] = pid; d['description'] = desc; d['createdAt'] = '2026-12-14T13:00:00+01:00'
    if mode: d['mode'] = mode
    if step: d['steps'] = [dict(step, inputs=d['steps'][0]['inputs'])]
    if inputs is not None: d['steps'][0]['inputs'] = inputs
    return d

# ---- 2b: the S23 rows on the iPhone
RUN = '2026-12-14-runanywhere-ios'
B = [('engine-r1', ENG + 'measure-2026-11-24-thermal-d2-android-r1-08-runanywhere-210708', 2), ('engine-r2', ENG + 'measure-2026-11-24-thermal-d2-android-r2-02-runanywhere-210708', 2),
     ('engine-r3', ENG + 'measure-2026-11-24-thermal-d2-android-r3-02-runanywhere-210708', 2), ('engine-r4', ENG + 'measure-2026-11-24-thermal-d2-android-r4-01-runanywhere-210708', 2),
     ('chat-latency', D3 + 'measure-2026-11-25-thermal-d3-chat-latency-android-runanywhere-033000', 3), ('gsm8k', D3 + 'measure-2026-11-25-thermal-d3-gsm8k-android-runanywhere-033000', 3),
     ('ifeval', D3 + 'measure-2026-11-25-thermal-d3-ifeval-android-runanywhere-033000', 3), ('bfcl', D3 + 'measure-2026-11-25-thermal-d3-bfcl-android-runanywhere-121700', 3),
     ('stt-ls', D3 + 'measure-2026-11-26-thermal-d3-stt-ls-android-runanywhere-131500', 3), ('stt-fleurs', D3 + 'measure-2026-12-07-thermal-d3-stt-fleurs-android-runanywhere-140000', 3),
     ('stt-longform', D3 + 'measure-2026-12-07-thermal-d3-stt-longform-android-runanywhere-140000', 2), ('tts', D3 + 'measure-2026-12-02-thermal-d3-tts-android-runanywhere-091500', 3)]
smoke_done = set()
for key, path, npilot in B:
    src = load(path + '.json'); st = src['steps'][0]; assert len(src['steps']) == 1 and st['adapterId'].startswith('runanywhere/')
    what = '%s, %s, iPhone 17 (variant ra)' % (st['adapterId'], st['modelId'])
    if st['adapterId'] not in smoke_done:
        smoke_done.add(st['adapterId'])
        sm = {'schemaVersion': '1.0.0', 'planId': 'smoke-2026-12-14-ra-ios-%s-%s' % (st['adapterId'].split('/')[1], T), 'mode': 'smoke', 'description': 'Smoke: ' + what, 'createdAt': '2026-12-14T13:00:00+01:00',
              'settings': {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}, 'steps': [{'adapterId': st['adapterId'], 'modelId': st['modelId'], 'inputs': SMOKE_IN}]}
        add(RUN + '-checks', 'order-ios.txt', 'ra', emit(RUN + '-checks', sm))
    if not key.startswith('engine-r') or key == 'engine-r1':
        pi = derive(src, 'measure-2026-12-14-ra-ios-pilot-%s-%s' % (key, T), 'Pilot (%d inputs): %s' % (npilot, what), inputs=st['inputs'][:npilot])
        if key == 'engine-r1': pi['settings'] = dict(pi['settings'], warmups=0, repeats=1)
        add(RUN + '-checks', 'order-ios.txt', 'ra', emit(RUN + '-checks', pi))
    fu = derive(src, 'measure-2026-12-14-ra-ios-%s-%s' % (key, T), '%s | same inputs and settings as the Galaxy S23 plan %s' % (what, os.path.basename(path)))
    if key.startswith('stt-'):
        # iOS: the Whisper directory registered as framework ONNX (as on Android) does not load ("no manifest .json found in
        # .../Models/ONNX/<id>"; smoke and pilot of 2026-12-14 are in the checks run). The same files registered under the SDK's
        # Sherpa framework id are tried in plans of their own (loadOpts.framework: 'sherpa'); the ONNX plans are not in the full order.
        emit(RUN, fu)
        sh = dict(st, loadOpts={'framework': 'sherpa'}); sh.pop('inputs')
        if key == 'stt-ls':
            sm = {'schemaVersion': '1.0.0', 'planId': 'smoke-2026-12-14-ra-ios-stt-sherpa-%s' % T, 'mode': 'smoke', 'description': 'Smoke: %s, registered as framework Sherpa' % what, 'createdAt': '2026-12-14T13:00:00+01:00',
                  'settings': {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}, 'steps': [dict(sh, inputs=SMOKE_IN)]}
            add(RUN + '-checks', 'order-ios-stt-sherpa.txt', 'ra', emit(RUN + '-checks', sm))
        add(RUN + '-checks', 'order-ios-stt-sherpa.txt', 'ra', emit(RUN + '-checks', derive(src, 'measure-2026-12-14-ra-ios-pilot-%s-sherpa-%s' % (key, T), 'Pilot: %s, registered as framework Sherpa' % what, inputs=st['inputs'][:npilot], step=sh)))
        add(RUN, 'order-ios-stt-sherpa.txt', 'ra', emit(RUN, derive(src, 'measure-2026-12-14-ra-ios-%s-sherpa-%s' % (key, T), '%s, registered as framework Sherpa | same inputs and settings as the Galaxy S23 plan %s' % (what, os.path.basename(path)), step=sh)))
    else:
        add(RUN, 'order-ios.txt', 'ra', emit(RUN, fu))

# ---- 2c: structured output, embeddings, photo questions on both phones
RUN = '2026-12-14-runanywhere-gaps'
QWEN = 'qwen3-1.7b-gguf-q4_0'; EMB = 'all-minilm-l6-v2-onnx-xenova'; GEMMA = 'gemma-4-e2b-it-qat-gguf-q4_0'
SRC = {'ios': {'structured': D3 + 'measure-2026-11-25-thermal-d3-structured-ios-llamarn-121600', 'embed': D3 + 'measure-2026-12-07-thermal-d3-embed-ios-llamarn-cpu-140000', 'vlm': D3 + 'measure-2026-11-27-thermal-d3-vlm-ios-litert-cpu-220000'},
       'android': {'structured': D3 + 'measure-2026-11-25-thermal-d3-structured-android-llamarn-full-121700', 'embed': D3 + 'measure-2026-12-07-thermal-d3-embed-android-llamarn-cpu-140000', 'vlm': D3 + 'measure-2026-11-25-thermal-d3-vlm-android-litert-cpu-121700'}}
SM = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
for plat in ('ios', 'android'):
    variant = 'ra' if plat == 'ios' else 'main'; t = 'ios' if plat == 'ios' else 's23'
    systems = [('structured', 'runanywhere/structured', QWEN, {'structuredMode': 'validationOnly'}, 'structured', 3, 'generateStructured, mode validationOnly (SDK default)'),
               ('structured-repair', 'runanywhere/structured', QWEN, {'structuredMode': 'repair'}, 'structured', 3, 'generateStructured, mode repair (one retry)'),
               ('embed', 'runanywhere/embed', EMB, None, 'embed', 3, 'embeddings.embed, ONNX all-MiniLM-L6-v2'),
               ('vlm', 'runanywhere/vlm', GEMMA, None, 'vlm', 3, 'vlm.generate, Gemma 4 E2B GGUF Q4_0 + mmproj')]
    for key, adapter, model, loadopts, srckey, npilot, note in systems:
        src = load(SRC[plat][srckey] + '.json'); assert len(src['steps']) == 1
        step = {'adapterId': adapter, 'modelId': model}
        if loadopts: step['loadOpts'] = loadopts
        what = '%s, %s, %s' % (adapter, note, 'iPhone 17 (variant ra)' if plat == 'ios' else 'Galaxy S23')
        ins = src['steps'][0]['inputs']
        if srckey == 'embed': pil = [i for i in ins if ':batch-corpus-' in i['id']][:2] + [i for i in ins if ':batch-claims-' in i['id']][:1]
        else: pil = ins[:npilot]
        order_checks = 'order-%s%s.txt' % (t, '-vlm' if key == 'vlm' else ''); order_full = order_checks
        if key != 'structured-repair':
            sm = {'schemaVersion': '1.0.0', 'planId': 'smoke-2026-12-14-ra-gaps-%s-%s-%s' % (plat, key, T), 'mode': 'smoke', 'description': 'Smoke: ' + what, 'createdAt': '2026-12-14T13:00:00+01:00', 'settings': SM, 'steps': [dict(step, inputs=SMOKE_IN)]}
            add(RUN + '-checks', order_checks, variant, emit(RUN + '-checks', sm))
        add(RUN + '-checks', order_checks, variant, emit(RUN + '-checks', derive(src, 'measure-2026-12-14-ra-gaps-pilot-%s-%s-%s' % (plat, key, T), 'Pilot: ' + what, inputs=pil, step=step)))
        fstep = dict(step)
        if key == 'vlm' and plat == 'android':
            # Galaxy S23: storage was freed for this 4.3 GB model with the user's consent on condition that it is removed after
            # the measurement, so the full plan asks the adapter to delete the SDK's copy at unload.
            fstep['loadOpts'] = {'deleteModelAfter': True}
        add(RUN, order_full, variant, emit(RUN, derive(src, 'measure-2026-12-14-ra-gaps-%s-%s-%s' % (plat, key, T), '%s | inputs and settings of %s' % (what, os.path.basename(SRC[plat][srckey])), step=fstep)))
# Round 2 of the structured checks (suffix -b): in round 1 the adapter passed the schema as an object and the SDK refused it
# ("llmGenerateProto: schema is not valid JSON"; JsonSchema is a JSON string). Fixed in builds ra 1214c / main 1214u.
for plat in ('ios', 'android'):
    variant = 'ra' if plat == 'ios' else 'main'; t = 'ios' if plat == 'ios' else 's23'
    src = load(SRC[plat]['structured'] + '.json')
    for key, mode in (('structured', 'validationOnly'), ('structured-repair', 'repair')):
        step = {'adapterId': 'runanywhere/structured', 'modelId': QWEN, 'loadOpts': {'structuredMode': mode}}
        if key == 'structured':
            add(RUN + '-checks', 'order-%s-structured-b.txt' % t, variant, emit(RUN + '-checks', {'schemaVersion': '1.0.0', 'planId': 'smoke-2026-12-14-ra-gaps-%s-structured-b-%s' % (plat, T), 'mode': 'smoke',
                'description': 'Smoke (round 2): runanywhere/structured, %s' % plat, 'createdAt': '2026-12-14T16:30:00+01:00', 'settings': SM, 'steps': [dict(step, inputs=SMOKE_IN)]}))
        add(RUN + '-checks', 'order-%s-structured-b.txt' % t, variant, emit(RUN + '-checks', derive(src, 'measure-2026-12-14-ra-gaps-pilot-%s-%s-b-%s' % (plat, key, T), 'Pilot (round 2): runanywhere/structured, mode %s, %s' % (mode, plat), inputs=src['steps'][0]['inputs'][:3], step=step)))
    add(RUN + '-checks', 'order-%s-vlm-b.txt' % t, variant, emit(RUN + '-checks', {'schemaVersion': '1.0.0', 'planId': 'smoke-2026-12-14-ra-gaps-%s-vlm-b-%s' % (plat, T), 'mode': 'smoke',
        'description': 'Smoke (round 2, the first one timed out while the SDK downloaded the 4.3 GB model): runanywhere/vlm, %s' % plat, 'createdAt': '2026-12-14T16:30:00+01:00', 'settings': SM,
        'steps': [{'adapterId': 'runanywhere/vlm', 'modelId': GEMMA, 'inputs': SMOKE_IN}]}))
for (run, name), lines in orders.items():
    open('%s%s/plans/%s' % (R, run, name), 'w').write(''.join(lines)); print(run, name, len(lines))
