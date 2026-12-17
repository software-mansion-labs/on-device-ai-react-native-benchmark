#!/usr/bin/env python3
# MediaPipe TextEmbedder (mediapipe/embed, EmbeddingGemma 300M .task) through bench-mediapipe-bridge, run 2026-12-11-mediapipe-embed.
# Plans are the expo-ai-kit SciFact plans of 2026-11-19-d3-embed (5183 documents + 300 claims in batches of 32) with the adapter,
# model and plan id changed and the delegate set. Per platform: smoke (3 sentences, cpu and gpu), pilot (2 document batches +
# 1 claim batch, cpu) and the full SciFact pass (cpu). Run from the repository root.
import json, os
R = 'bench/results/runs/'; RUN = '2026-12-11-mediapipe-embed'; SRC = R + '2026-11-19-d3-embed/plans/'
ADAPTER = 'mediapipe/embed'; MODEL = 'embeddinggemma-300m-mediapipe-int4int8'; T = '170000'
os.makedirs(R + RUN + '/plans', exist_ok=True)
def emit(d):
    json.dump(d, open('%s%s/plans/%s.json' % (R, RUN, d['planId']), 'w'), indent=1, ensure_ascii=False); return d['planId']
def order(name, ids):
    open('%s%s/plans/%s' % (R, RUN, name), 'w').write(''.join('native %s\n' % i for i in ids)); print(name, ids)
def smoke(plat, backend):
    return emit({'schemaVersion': '1.0.0', 'planId': 'smoke-2026-12-11-mpembed-%s-%s-%s' % (plat, backend, T), 'mode': 'smoke',
                 'description': 'MediaPipe TextEmbedder smoke (3 sentences), %s, delegate %s' % (plat, backend), 'createdAt': '2026-12-11T17:00:00+01:00',
                 'steps': [{'adapterId': ADAPTER, 'modelId': MODEL, 'backend': backend, 'inputs': [{'id': 'smoke', 'payload': {'smoke': True}}]}]})
for plat, src in [('android', 'measure-2026-11-19-d3-embed-android-aikit-114237'), ('ios', 'measure-2026-11-19-d3-embed-ios-aikit-114239')]:
    d = json.load(open(SRC + src + '.json'))
    assert len(d['steps']) == 1 and d['steps'][0]['adapterId'] == 'expo-ai-kit/embed'
    inputs = d['steps'][0]['inputs']
    corpus = [i for i in inputs if ':batch-corpus-' in i['id']]; claims = [i for i in inputs if ':batch-claims-' in i['id']]
    assert len(corpus) + len(claims) == len(inputs) and sum(len(i['payload']['texts']) for i in corpus) == 5183 and sum(len(i['payload']['texts']) for i in claims) == 300
    def measure(kind, ins, note):
        e = json.loads(json.dumps(d))
        e['planId'] = 'measure-2026-12-11-mpembed-%s-%s-cpu-%s' % (kind, plat, T)
        e['description'] = 'MediaPipe TextEmbedder 1.2.2 (bridge), EmbeddingGemma 300M .task, delegate cpu, %s | source plan %s | %s' % (note, src, d.get('description', ''))
        e['createdAt'] = '2026-12-11T17:00:00+01:00'
        e['steps'] = [{'adapterId': ADAPTER, 'modelId': MODEL, 'backend': 'cpu', 'inputs': ins}]
        return emit(e)
    s_cpu = smoke(plat, 'cpu'); s_gpu = smoke(plat, 'gpu')
    pilot = measure('pilot', corpus[:2] + claims[:1], 'pilot: 2 document batches + 1 claim batch (96 texts)')
    full = measure('scifact', inputs, 'full SciFact pass (%d batches)' % len(inputs))
    tgt = 's23' if plat == 'android' else 'ios'
    order('order-%s.txt' % tgt, [s_cpu, pilot, full])
    order('order-%s-gpu-smoke.txt' % tgt, [s_gpu])
