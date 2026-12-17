#!/usr/bin/env python3
# Cool-phone repeats of the systems that never had a fully cool measurement (2026-12-09):
# S23: llama.rn and @react-native-ai/llama on Hexagon, expo-ai-kit IFEval (source plans ended on "moderate");
# iPhone: MediaPipe Whisper tiny and Moonshine on GPU, LibriSpeech (source plans ran on "serious").
# Each source plan is cut into chunks (fresh app start and the queue's thermal gate between them); same inputs, same settings.
import json, os
R = 'bench/results/runs'; OUT = R + '/2026-12-09-cool-rest/plans'
T = R + '/2026-11-24-thermal-d3/plans/'; M = R + '/2026-11-24-accel-mediapipe-stt/plans/'
S23 = [  # (slug, variant, source, chunk size)
 ('chat-llamarn-htp', 'main', T + 'measure-2026-11-25-thermal-accel-d3-chat-latency-android-llamarn-htp-121700', 15),
 ('gsm8k-llamarn-htp', 'main', T + 'measure-2026-11-25-thermal-accel-d3-gsm8k-android-llamarn-htp-121700', 25),
 ('gsm8k-rnai-htp', 'main', T + 'measure-2026-11-25-thermal-accel-d3-gsm8k-android-rnai-htp-121700', 25),
 ('ifeval-llamarn-htp', 'main', T + 'measure-2026-11-25-thermal-accel-d3-ifeval-android-llamarn-htp-121700', 25),
 ('ifeval-rnai-htp', 'main', T + 'measure-2026-11-25-thermal-accel-d3-ifeval-android-rnai-htp-121700', 25),
 ('bfcl-rnai-htp', 'main', T + 'measure-2026-11-26-thermal-accel-d3-bfcl-android-rnai-htp-c-090000', 25),
 ('structured-rnai-htp', 'main', T + 'measure-2026-11-25-thermal-accel-d3-structured-android-rnai-htp-121700', 25),
 ('ifeval-aikit', 'native', T + 'measure-2026-11-25-thermal-d3-ifeval-android-aikit-033000', 25),
]
IOS = [
 ('ls-mp-whisper-gpu', 'native', M + 'measure-2026-11-24-accel-stt-ls-ios-mp-whisper-gpu-123327', 100),
 ('ls-mp-moonshine-gpu', 'native', M + 'measure-2026-11-24-accel-stt-ls-ios-mp-moonshine-gpu-123327', 100),
]
def gen(items, plat, order):
    per = []
    for slug, var, src, n in items:
        d = json.load(open(src + '.json')); assert len(d['steps']) == 1
        inp = d['steps'][0]['inputs']; ids = []
        for i in range(0, len(inp), n):
            pid = 'measure-2026-12-09-cool-%s-%s-c%02d-%s' % (plat, slug, i // n + 1, '004500' if 'htp' in slug else '001500')  # htp: second ids, the 001500 ones ran on OpenCL (build with the RNE QNN backend offers no HTP0)
            p = json.loads(json.dumps(d)); p['planId'] = pid; p['steps'][0]['inputs'] = inp[i:i + n]
            p['description'] = 'Cool repeat 2026-12-09, chunk %d (inputs %d-%d) of %s | %s' % (i // n + 1, i, i + len(inp[i:i + n]) - 1, os.path.basename(src), d.get('description', ''))
            json.dump(p, open('%s/%s.json' % (OUT, pid), 'w'), indent=1, ensure_ascii=False); ids.append((var, pid))
        per.append(ids)
    return per
def write(name, rows): open(OUT + '/' + name, 'w').write(''.join('%s %s\n' % r for r in rows)); print(name, len(rows))
s = gen(S23, 'android', None)
main = [x for x in s if x[0][0] == 'main']; rr = []
for k in range(max(map(len, main))):       # round-robin over systems so no library always gets the freshest phone
    for x in main:
        if k < len(x): rr.append(x[k])
write('order-s23-main.txt', rr); write('order-s23-native.txt', [r for x in s if x[0][0] == 'native' for r in x])
i = gen(IOS, 'ios', None); rr = []
for k in range(4):
    for x in i: rr.append(x[k])
write('order-ios-native.txt', rr)
