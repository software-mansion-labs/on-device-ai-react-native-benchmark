#!/usr/bin/env python3
# Tool calling (BFCL 100) of expo-ai-kit 0.18.2, the version of every other expo-ai-kit measurement, on both phones:
# run 2026-12-15-aikit018-tools (smoke and pilot in <run>-checks). Qwen3 1.7B on LiteRT-LM with the model file of those
# measurements (qwen3-1.7b-litertlm-wi4b32) on the CPU (0.18.2 pins Qwen3 to the CPU), and Apple Foundation Models on
# the iPhone 17. The plans are the iPhone plans of 2026-12-11-wrapper-tools (measured on 0.19.0) with the model swapped
# and new ids; the 100 BFCL inputs are the same on both phones. Variant native. Run from the repository root.
import glob, json, os
R = 'bench/results/runs/'; RUN = '2026-12-15-aikit018-tools'; T = '123000'; QWEN = 'qwen3-1.7b-litertlm-wi4b32'
SRC = glob.glob(R + '2026-12-11-wrapper-tools*/plans/*.json')
ref = json.load(open(R + '2026-11-24-thermal-d3/plans/measure-2026-11-25-thermal-d3-bfcl-android-llamarn-121700.json'))['steps'][0]['inputs']
orders = {}
for plat, phone, tgt, keys in (('android', 'Galaxy S23', 's23', ['aikit-qwen-cpu']), ('ios', 'iPhone 17', 'ios', ['aikit-qwen-cpu', 'aikit-fm'])):
    for key in keys:
        for kind, run in (('smoke-2026-12-11-wtools-ios-', RUN + '-checks'), ('measure-2026-12-11-wtools-pilot-ios-', RUN + '-checks'), ('measure-2026-12-11-wtools-bfcl-ios-', RUN)):
            src = [f for f in SRC if os.path.basename(f).startswith(kind + key + '-')]
            assert len(src) == 1, (kind, key, src)
            d = json.load(open(src[0])); st = d['steps'][0]; assert st['adapterId'] == 'expo-ai-kit/tools'
            if 'qwen' in key: assert st['backend'] == 'cpu'; st['modelId'] = QWEN
            if 'bfcl' in kind: assert st['inputs'] == ref
            d['planId'] = kind.replace('2026-12-11-wtools', '2026-12-15-aikit018-tools').replace('-ios-', '-%s-' % plat) + '%s-%s' % (key, T)
            d['description'] = d['description'].split(' | ')[0].replace('iPhone 17', phone) + ' | %s, expo-ai-kit 0.18.2%s; plan of %s with a new id' % (phone, ', model file ' + QWEN if 'qwen' in key else '', os.path.basename(src[0]))
            d['createdAt'] = '2026-12-15T12:30:00+01:00'
            os.makedirs(R + run + '/plans', exist_ok=True)
            json.dump(d, open('%s%s/plans/%s.json' % (R, run, d['planId']), 'w'), indent=1, ensure_ascii=False)
            orders.setdefault((run, tgt), []).append(d['planId'])
for (run, tgt), ids in orders.items():
    open('%s%s/plans/order-%s.txt' % (R, run, tgt), 'w').write(''.join('native %s\n' % i for i in ids)); print(run, tgt, ids)
