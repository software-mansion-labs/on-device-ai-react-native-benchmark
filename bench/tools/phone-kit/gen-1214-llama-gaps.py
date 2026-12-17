#!/usr/bin/env python3
# Stage 1 of closing the coverage-table gaps (2026-12-14): the two llama libraries.
#   run 2026-12-14-llama-embed: @react-native-ai/llama/embed on SciFact, the plans of the llama.rn row
#       (2026-11-24-thermal-d3: iPhone Metal and CPU, Galaxy S23 CPU and Hexagon HTP0) with the adapter changed.
#   run 2026-12-14-llama-tts: llama.rn/tts and @react-native-ai/llama/tts with OuteTTS 0.3 500M + WavTokenizer on the
#       LJ Speech texts of D3 3.4 (100 sentences + 20 passages; inputs of the RNE Kokoro plan of 2026-11-24-thermal-d3).
#       iPhone: Metal, CPU. Galaxy S23: CPU, OpenCL (the library's default GPU device), Hexagon HTP0.
# Smoke and pilot plans go to <run>-checks. Run from the repository root.
import json, os
R = 'bench/results/runs/'; T = '110000'; SRC = R + '2026-11-24-thermal-d3/plans/'
MODEL_TTS = 'outetts-0.3-500m-gguf-q4_k_m'; HTP = {'contextParams': {'devices': ['HTP0']}}
SETTINGS = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
def emit(run, d):
    os.makedirs(R + run + '/plans', exist_ok=True)
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, d['planId']), 'w'), indent=1, ensure_ascii=False); return d['planId']
def order(run, name, ids):
    open('%s%s/plans/%s' % (R, run, name), 'w').write(''.join('main %s\n' % i for i in ids)); print(run, name, len(ids))
def plan(pid, mode, desc, step):
    return {'schemaVersion': '1.0.0', 'planId': pid, 'mode': mode, 'description': desc, 'createdAt': '2026-12-14T11:00:00+01:00', 'settings': SETTINGS, 'steps': [step]}
def step(adapter, model, backend, load, inputs):
    s = {'adapterId': adapter, 'modelId': model, 'backend': backend}
    if load: s['loadOpts'] = load
    s['inputs'] = inputs
    return s

# ---- embeddings
RUN = '2026-12-14-llama-embed'; ADAPTER = '@react-native-ai/llama/embed'
EMB = [('ios', 'gpu', 'measure-2026-12-07-thermal-d3-embed-ios-llamarn-gpu-140000'), ('ios', 'cpu', 'measure-2026-12-07-thermal-d3-embed-ios-llamarn-cpu-140000'),
       ('android', 'cpu', 'measure-2026-12-07-thermal-d3-embed-android-llamarn-cpu-140000'), ('android', 'htp', 'measure-2026-11-25-thermal-accel-d3-embed-android-llamarn-htp-121700')]
orders = {}
for plat, key, src in EMB:
    d = json.load(open(SRC + src + '.json')); s = d['steps'][0]
    assert len(d['steps']) == 1 and s['adapterId'] == 'llama.rn/embed' and len(s['inputs']) == 172
    inputs = s['inputs']; corpus = [i for i in inputs if ':batch-corpus-' in i['id']]; claims = [i for i in inputs if ':batch-claims-' in i['id']]
    load = s.get('loadOpts'); what = '%s, all-MiniLM-L6-v2 GGUF f16, %s %s' % (ADAPTER, plat, key)
    sm = emit(RUN + '-checks', plan('smoke-2026-12-14-rnai-embed-%s-%s-%s' % (plat, key, T), 'smoke', 'Smoke (sentence pair): ' + what,
              step(ADAPTER, s['modelId'], s['backend'], load, [{'id': 'smoke-embed-pair', 'payload': {'texts': ['A cat is sleeping on the warm windowsill.', 'A kitten naps in the sunshine by the window.']}}])))
    pi = emit(RUN + '-checks', plan('measure-2026-12-14-rnai-embed-pilot-%s-%s-%s' % (plat, key, T), 'measure', 'Pilot (2 document batches + 1 claim batch, 96 texts): ' + what,
              step(ADAPTER, s['modelId'], s['backend'], load, corpus[:2] + claims[:1])))
    fu = emit(RUN, plan('measure-2026-12-14-rnai-embed-scifact-%s-%s-%s' % (plat, key, T), 'measure', 'Full SciFact (172 batches of 32): %s | inputs and settings of %s' % (what, src),
              step(ADAPTER, s['modelId'], s['backend'], load, inputs)))
    t = 'ios' if plat == 'ios' else 's23'
    orders.setdefault((RUN + '-checks', 'order-%s.txt' % t), []).extend([sm, pi])
    # Hexagon: on 2026-12-14 the Galaxy S23 no longer lists the HTP0 device (smoke and pilot ran on OpenCL, also with
    # llama.rn 0.13.0-rc.9 and with an APK built without legacy packaging), so the HTP plan is not in the full order.
    if key != 'htp': orders.setdefault((RUN, 'order-%s.txt' % t), []).append(fu)
    if key == 'htp':
        # Instead: the library's default GPU device on the S23 (OpenCL), the accelerator that is available.
        orders[(RUN, 'order-%s.txt' % t)].append(emit(RUN, plan('measure-2026-12-14-rnai-embed-scifact-android-opencl-%s' % T, 'measure',
            'Full SciFact (172 batches of 32): %s, all-MiniLM-L6-v2 GGUF f16, android opencl (default GPU device) | inputs of %s' % (ADAPTER, src), step(ADAPTER, s['modelId'], 'gpu', None, inputs))))

# ---- TTS
RUN = '2026-12-14-llama-tts'
tts_in = {}
for plat, src in [('ios', 'measure-2026-12-02-thermal-d3-tts-ios-rne-091500'), ('android', 'measure-2026-12-02-thermal-d3-tts-android-rne-091500')]:
    d = json.load(open(SRC + src + '.json')); ins = d['steps'][0]['inputs']; assert len(ins) == 120
    tts_in[plat] = [{k: v for k, v in i.items() if k != 'payload'} for i in ins]  # text only: voice / speed payloads are Kokoro's
short = lambda plat: [i for i in tts_in[plat] if len(i['text']) < 200]; passage = lambda plat: [i for i in tts_in[plat] if len(i['text']) >= 200]
SMOKE_IN = [{'id': 'smoke-tts-sentence', 'text': 'The quick brown fox jumps over the lazy dog near the river bank.'}]
SYS = [('ios', 'gpu', 'gpu', None), ('ios', 'cpu', 'cpu', None), ('android', 'cpu', 'cpu', None), ('android', 'opencl', 'gpu', None), ('android', 'htp', 'gpu', HTP)]
for lib, adapter in [('llamarn', 'llama.rn/tts'), ('rnai', '@react-native-ai/llama/tts')]:
    for plat, key, backend, load in SYS:
        what = '%s, OuteTTS 0.3 500M Q4_K_M + WavTokenizer, %s %s' % (adapter, plat, key)
        sm = emit(RUN + '-checks', plan('smoke-2026-12-14-%s-tts-%s-%s-%s' % (lib, plat, key, T), 'smoke', 'Smoke (one sentence): ' + what, step(adapter, MODEL_TTS, backend, load, SMOKE_IN)))
        pi = emit(RUN + '-checks', plan('measure-2026-12-14-%s-tts-pilot-%s-%s-%s' % (lib, plat, key, T), 'measure', 'Pilot (3 sentences + 1 passage): ' + what,
                  step(adapter, MODEL_TTS, backend, load, short(plat)[:3] + passage(plat)[:1])))
        fu = emit(RUN, plan('measure-2026-12-14-%s-tts-ljspeech-%s-%s-%s' % (lib, plat, key, T), 'measure', 'LJ Speech text, 100 sentences + 20 passages (D3 3.4 protocol): ' + what,
                  step(adapter, MODEL_TTS, backend, load, tts_in[plat])))
        t = 'ios' if plat == 'ios' else 's23'
        orders.setdefault((RUN + '-checks', 'order-%s-%s.txt' % (t, lib)), []).extend([sm, pi])
        if key != 'htp': orders.setdefault((RUN, 'order-%s-%s.txt' % (t, lib)), []).append(fu)  # HTP0 not available, see above
print('tts inputs', len(tts_in['ios']), 'short', len(short('ios')), 'passages', len(passage('ios')), 'same texts on both', [i['text'] for i in tts_in['ios']] == [i['text'] for i in tts_in['android']])
for (run, name), ids in orders.items(): order(run, name, ids)

# ---- TTS with @react-native-ai/llama 0.13.0 (build 1214r: llama.rn 0.13.0-rc.9, ai 7.0.185). The pinned 0.12.0 fails on
# every text ("Cannot read property 'language' of null": it calls llama.rn's pre-0.13 speech API), so the newer provider
# release is measured in its own run, on the same llama.rn as the llama.rn/tts rows.
RUN = '2026-12-14-llama-tts-rnai013'; orders = {}
for plat, key, backend, load in SYS:
    if key == 'htp': continue
    adapter = '@react-native-ai/llama/tts'; what = '%s 0.13.0, OuteTTS 0.3 500M Q4_K_M + WavTokenizer, %s %s' % (adapter, plat, key)
    sm = emit(RUN + '-checks', plan('smoke-2026-12-14-rnai013-tts-%s-%s-%s' % (plat, key, T), 'smoke', 'Smoke (one sentence): ' + what, step(adapter, MODEL_TTS, backend, load, SMOKE_IN)))
    pi = emit(RUN + '-checks', plan('measure-2026-12-14-rnai013-tts-pilot-%s-%s-%s' % (plat, key, T), 'measure', 'Pilot (3 sentences + 1 passage): ' + what, step(adapter, MODEL_TTS, backend, load, short(plat)[:3] + passage(plat)[:1])))
    fu = emit(RUN, plan('measure-2026-12-14-rnai013-tts-ljspeech-%s-%s-%s' % (plat, key, T), 'measure', 'LJ Speech text, 100 sentences + 20 passages (D3 3.4 protocol): ' + what, step(adapter, MODEL_TTS, backend, load, tts_in[plat])))
    t = 'ios' if plat == 'ios' else 's23'
    orders.setdefault((RUN + '-checks', 'order-%s.txt' % t), []).extend([sm, pi]); orders.setdefault((RUN, 'order-%s.txt' % t), []).append(fu)
for (run, name), ids in orders.items(): order(run, name, ids)

# ---- Control (iPhone 17, Metal): the tree's versions, llama.rn 0.13.0-rc.12 + @react-native-ai/llama 0.13.0 (build 1214t),
# with the OuteTTS 0.3 file set the rc.12 README points to (BricksDisplay repo, codec with builtin voices). The rc.9 rows
# scored an intelligibility WER near 50 %; this run tells whether that is the release or the model.
RUN = '2026-12-14-llama-tts-rc12'; orders = {}; MODEL_B = 'outetts-0.3-500m-bricks-gguf-q4_k_m'
for lib, adapter in [('llamarn', 'llama.rn/tts'), ('rnai013', '@react-native-ai/llama/tts')]:
    what = '%s on llama.rn 0.13.0-rc.12, OuteTTS 0.3 500M Q4_K_M + codec-q4_k_m (BricksDisplay), ios gpu' % adapter
    sm = emit(RUN + '-checks', plan('smoke-2026-12-14-rc12-%s-tts-ios-gpu-%s' % (lib, T), 'smoke', 'Smoke (one sentence): ' + what, step(adapter, MODEL_B, 'gpu', None, SMOKE_IN)))
    pi = emit(RUN + '-checks', plan('measure-2026-12-14-rc12-%s-tts-pilot-ios-gpu-%s' % (lib, T), 'measure', 'Pilot (3 sentences + 1 passage): ' + what, step(adapter, MODEL_B, 'gpu', None, short('ios')[:3] + passage('ios')[:1])))
    fu = emit(RUN, plan('measure-2026-12-14-rc12-%s-tts-ljspeech-ios-gpu-%s' % (lib, T), 'measure', 'LJ Speech text, 100 sentences + 20 passages (D3 3.4 protocol): ' + what, step(adapter, MODEL_B, 'gpu', None, tts_in['ios'])))
    orders.setdefault((RUN + '-checks', 'order-ios.txt'), []).extend([sm, pi]); orders.setdefault((RUN, 'order-ios.txt'), []).append(fu)
# The Metal control scored WER 3 % (llama.rn) against 52 % on rc.9, so the same pair is measured on the remaining
# systems too: iPhone CPU, Galaxy S23 CPU and OpenCL (orders *-rest). Galaxy S23 = main build 1214v, iPhone = 1214t.
for lib, adapter in [('llamarn', 'llama.rn/tts'), ('rnai013', '@react-native-ai/llama/tts')]:
    for plat, key, backend in [('ios', 'cpu', 'cpu'), ('android', 'cpu', 'cpu'), ('android', 'opencl', 'gpu')]:
        what = '%s on llama.rn 0.13.0-rc.12, OuteTTS 0.3 500M Q4_K_M + codec-q4_k_m (BricksDisplay), %s %s' % (adapter, plat, key)
        t = 'ios' if plat == 'ios' else 's23'
        pi = emit(RUN + '-checks', plan('measure-2026-12-14-rc12-%s-tts-pilot-%s-%s-%s' % (lib, plat, key, T), 'measure', 'Pilot (3 sentences + 1 passage): ' + what, step(adapter, MODEL_B, backend, None, short(plat)[:3] + passage(plat)[:1])))
        fu = emit(RUN, plan('measure-2026-12-14-rc12-%s-tts-ljspeech-%s-%s-%s' % (lib, plat, key, T), 'measure', 'LJ Speech text, 100 sentences + 20 passages (D3 3.4 protocol): ' + what, step(adapter, MODEL_B, backend, None, tts_in[plat])))
        orders.setdefault((RUN + '-checks', 'order-%s-rest.txt' % t), []).append(pi); orders.setdefault((RUN, 'order-%s-rest.txt' % t), []).append(fu)
for (run, name), ids in orders.items(): order(run, name, ids)
