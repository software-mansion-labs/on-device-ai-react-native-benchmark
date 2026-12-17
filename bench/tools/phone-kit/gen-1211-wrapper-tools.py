#!/usr/bin/env python3
# Tool calling (BFCL 100) for the four system wrappers on the iPhone 17, run 2026-12-11-wrapper-tools:
# @react-native-ai/apple, expo-ai, expo-local-llm (variant main, Apple Foundation Models) and expo-ai-kit (variant native,
# Apple Foundation Models and Qwen3 1.7B on LiteRT-LM). Inputs are the 100 BFCL cases of the llama.rn iPhone plan of
# 2026-11-24-thermal-d3, unchanged. Per system: a smoke (weather tool), a pilot (6 cases) and the full plan.
# Tool names: BFCL has names with a dot in 63 of the 100 cases. expo-ai accepts identifiers only, so its adapter always
# sends `a_b`. For @react-native-ai/apple and expo-local-llm both spellings are measured (loadOpts.toolNames).
# expo-local-llm is measured with its documented flat parameter types and with the JSON Schema types passed through
# (loadOpts.paramTypes). expo-ai has no sampling control, so its full plan runs twice. Run from the repository root.
import json, os
R = 'bench/results/runs/'; RUN = '2026-12-11-wrapper-tools'; T = '200000'
# Pilot and expo-ai-kit smoke ids: suffix 193000. The first attempts (suffix 200000) ran on build 1211t, which had no stop
# after the first model turn (main) or was built without the native modules (native); their done markers stay on the phone.
PT = '193000'
SRC = R + '2026-11-24-thermal-d3/plans/measure-2026-11-25-thermal-d3-bfcl-ios-llamarn-121600.json'
FM = 'apple-foundation-models-system'; QWEN = 'qwen3-1.7b-litertlm-wi4b32-rt018'
os.makedirs(R + RUN + '/plans', exist_ok=True)
src = json.load(open(SRC)); inputs = src['steps'][0]['inputs']
assert len(inputs) == 100 and all(i['payload']['tools'] for i in inputs)

def nonflat(tool):
    return any(p.get('type') in ('array', 'object') for p in (tool['parameters'].get('properties') or {}).values())
def pick(pred, n):
    return [i for i in inputs if pred(i)][:n]
dotted = lambda i: any('.' in t['name'] for t in i['payload']['tools'])
pilot = []
for group in (pick(lambda i: not dotted(i) and not any(nonflat(t) for t in i['payload']['tools']), 2),
              pick(lambda i: dotted(i) and len(i['payload']['tools']) > 1, 2),
              pick(lambda i: any(nonflat(t) for t in i['payload']['tools']), 2)):
    pilot += [g for g in group if g not in pilot]
print('pilot cases:', [i['id'] for i in pilot])

# key, variant, adapter, model, backend, loadOpts, note
SYSTEMS = [
    ('apple', 'main', '@react-native-ai/apple/tools', FM, None, {'toolNames': 'original'}, 'tool names as in BFCL'),
    ('apple-us', 'main', '@react-native-ai/apple/tools', FM, None, {'toolNames': 'underscore'}, 'tool names with _ for .'),
    ('expoai', 'main', 'expo-ai/tools', FM, None, None, 'tool names with _ for . (package rule), pass 1'),
    ('expoai-b', 'main', 'expo-ai/tools', FM, None, None, 'tool names with _ for . (package rule), pass 2 (no sampling control)'),
    ('expolocal', 'main', 'expo-local-llm/tools', FM, None, {'toolNames': 'original', 'paramTypes': 'documented'}, 'documented parameter types, names as in BFCL'),
    ('expolocal-us', 'main', 'expo-local-llm/tools', FM, None, {'toolNames': 'underscore', 'paramTypes': 'documented'}, 'documented parameter types, names with _'),
    ('expolocal-native', 'main', 'expo-local-llm/tools', FM, None, {'toolNames': 'original', 'paramTypes': 'native'}, 'JSON Schema types passed through, names as in BFCL'),
    ('expolocal-native-us', 'main', 'expo-local-llm/tools', FM, None, {'toolNames': 'underscore', 'paramTypes': 'native'}, 'JSON Schema types passed through, names with _'),
    ('aikit-fm', 'native', 'expo-ai-kit/tools', FM, None, None, 'Apple Foundation Models'),
    ('aikit-qwen-gpu', 'native', 'expo-ai-kit/tools', QWEN, 'gpu', None, 'Qwen3 1.7B LiteRT-LM, GPU'),
    ('aikit-qwen-cpu', 'native', 'expo-ai-kit/tools', QWEN, 'cpu', None, 'Qwen3 1.7B LiteRT-LM, CPU'),
]
SETTINGS = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
def step(adapter, model, backend, load, ins):
    s = {'adapterId': adapter, 'modelId': model}
    if backend: s['backend'] = backend
    if load: s['loadOpts'] = load
    s['inputs'] = ins
    return s
def emit(pid, mode, desc, st):
    json.dump({'schemaVersion': '1.0.0', 'planId': pid, 'mode': mode, 'description': desc, 'createdAt': '2026-12-11T20:00:00+01:00', 'settings': SETTINGS, 'steps': [st]},
              open('%s%s/plans/%s.json' % (R, RUN, pid), 'w'), indent=1, ensure_ascii=False)
    return pid
orders = {'smoke-main': [], 'smoke-native': [], 'pilot-main': [], 'pilot-native': [], 'full-main': [], 'full-native': []}
SMOKE_IN = [{'id': 'smoke-weather-tool', 'text': "What's the weather in Paris in celsius?", 'payload': {'maxNewTokens': 256}}]
for key, variant, adapter, model, backend, load, note in SYSTEMS:
    what = '%s, %s' % (adapter, note)
    if not key.endswith('-b'):
        orders['smoke-' + variant].append(emit('smoke-2026-12-11-wtools-ios-%s-%s' % (key, PT if variant == 'native' else T), 'smoke', 'Tool calling smoke (weather tool): ' + what, step(adapter, model, backend, load, SMOKE_IN)))
        orders['pilot-' + variant].append(emit('measure-2026-12-11-wtools-pilot-ios-%s-%s' % (key, PT), 'measure', 'Tool calling pilot (6 BFCL cases): ' + what, step(adapter, model, backend, load, pilot)))
    orders['full-' + variant].append(emit('measure-2026-12-11-wtools-bfcl-ios-%s-%s' % (key, T), 'measure',
        'Tool calling, BFCL 100 (50 simple + 50 multiple), iPhone 17: %s | inputs of %s' % (what, os.path.basename(SRC)), step(adapter, model, backend, load, inputs)))
for name, ids in orders.items():
    variant = name.split('-')[1]
    open('%s%s/plans/order-ios-%s.txt' % (R, RUN, name), 'w').write(''.join('%s %s\n' % (variant, i) for i in ids)); print(name, len(ids))
