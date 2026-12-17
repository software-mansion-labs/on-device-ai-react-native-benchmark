#!/usr/bin/env python3
# Engine-level test (dataset `engine`: prompt-128 and prompt-1024, greedy, 256 new tokens) of react-native-executorch
# 1.0.0 with 20 measured runs per prompt, as the other libraries have in 2026-11-24-thermal-engine: 4 rounds of one plan
# per system, each plan 1 warm-up + 5 measured runs per prompt, systems alternating between rounds, thermal gate before
# every plan. Run 2026-12-17-rne-engine-n20 (smoke in <run>-checks). The 1.0.0 rows so far had one such round (n = 5).
#   iPhone 17: qwen3-1.7b-rne-mlx-int4-v100 (MLX), qwen3-1.7b-rne-xnnpack-8da4w (XNNPACK)
#   Galaxy S23: qwen3-1.7b-rne-xnnpack-8da4w (XNNPACK)
# Plans are copies of the 2026-12-07 / 2026-12-09 plans with new ids. Variant main. Run from the repository root.
import json, os
R = 'bench/results/runs/'; RUN = '2026-12-17-rne-engine-n20'; T = '120000'
SRC = {('ios', 'mlx'): R + '2026-12-09-rne-mlxfix/plans/measure-2026-12-09-mlxfix-d2-ios-qwen3-mlx-003000.json',
       ('ios', 'xnnpack'): R + '2026-12-07-rne-100/plans/measure-2026-12-07-rne100-d2-ios-qwen3-xnnpack-231500.json',
       ('android', 'xnnpack'): R + '2026-12-07-rne-100/plans/measure-2026-12-07-rne100-d2-android-qwen3-xnnpack-231500.json'}
SM = {'warmups': 0, 'repeats': 1, 'interleave': False, 'measureMemory': True, 'stopOnError': False}
orders = {}
def emit(run, d):
    os.makedirs(R + run + '/plans', exist_ok=True)
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, d['planId']), 'w'), indent=1, ensure_ascii=False); return d['planId']
for plat, tgt, systems in (('ios', 'ios', ['mlx', 'xnnpack']), ('android', 's23', ['xnnpack'])):
    for key in systems:
        d = json.load(open(SRC[(plat, key)])); st = d['steps'][0]
        assert d['settings'] == {'warmups': 1, 'repeats': 5, 'interleave': True, 'measureMemory': True, 'stopOnError': False}
        assert [i['id'] for i in st['inputs']] == ['engine:prompt-128', 'engine:prompt-1024'] and all(i['payload'] == {'maxNewTokens': 256} for i in st['inputs'])
        s = json.loads(json.dumps(d)); s.update(planId='smoke-2026-12-17-rne-engine-%s-%s-%s' % (plat, key, T), mode='smoke', settings=SM, createdAt='2026-12-17T12:00:00+01:00',
                                                description='Smoke: react-native-executorch/llm, %s, %s' % (st['modelId'], plat))
        s['steps'] = [{k: v for k, v in st.items() if k != 'inputs'}]; s['steps'][0]['inputs'] = [{'id': 'smoke', 'payload': {'smoke': True}}]
        orders.setdefault((RUN + '-checks', tgt), []).append(emit(RUN + '-checks', s))
    for rnd in (1, 2, 3, 4):
        for key in (systems if rnd % 2 else systems[::-1]):
            d = json.load(open(SRC[(plat, key)]))
            d.update(planId='measure-2026-12-17-rne-engine-%s-r%d-%s-%s' % (plat, rnd, key, T), createdAt='2026-12-17T12:00:00+01:00',
                     description='Engine level, react-native-executorch 1.0.0, round %d of 4 (1 warm-up + 5 measured runs per prompt; 20 measured per prompt over the rounds) | plan of %s with a new id' % (rnd, os.path.basename(SRC[(plat, key)])))
            orders.setdefault((RUN, tgt), []).append(emit(RUN, d))
for (run, tgt), ids in orders.items():
    open('%s%s/plans/order-%s.txt' % (R, run, tgt), 'w').write(''.join('main %s\n' % i for i in ids)); print(run, tgt, ids)
