#!/usr/bin/env python3
# Whisper base.en Vulkan, second re-export at HF tag v1.1.0-dev (HF commit c05c61937 of 2026-12-10; react-native-executorch PR #1688).
#  A) 2026-12-11-rne-whisper-vulkan: the four benchmark plans of the Vulkan fp16 row (LibriSpeech 400, FLEURS 200, long-form 10,
#     live 10), copied from 2026-12-09-rne-whisper-dev with only the model id changed. These replace the row.
#  B) 2026-12-11-rne-whisper-vulkan-recheck: the control plans of 2026-12-09-rne-whisper-vulkan-check (old file against new file,
#     fp16 and int8, as recorded and scaled to peak 0.5), with the new file. Not a benchmark row.
import json, os, re
R = 'bench/results/runs/'
def emit(run, pid, d, note):
    os.makedirs(R + run + '/plans', exist_ok=True)
    src = d['planId']; d['planId'] = pid; d['description'] = note + ' | source plan ' + src + ' | ' + d.get('description', '')
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, pid), 'w'), indent=1, ensure_ascii=False)
def order(run, name, ids):
    open('%s%s/plans/%s' % (R, run, name), 'w').write(''.join('main %s\n' % i for i in ids)); print(run, name, len(ids))
def new(d):
    for s in d['steps']:
        assert s['modelId'].endswith('-v110dev') and 'vulkan' in s['modelId'], s['modelId']
        s['modelId'] += '2'
    return d
# A
A = '2026-12-11-rne-whisper-vulkan'; S = R + '2026-12-09-rne-whisper-dev/plans/'; ids = []
for k in ['stt-ls', 'stt-fleurs', 'stt-longform', 'sttlive']:
    d = json.load(open(S + 'measure-2026-12-09-whisperdev-%s-android-vulkan-003000.json' % k))
    pid = 'measure-2026-12-11-whispervk-%s-android-vulkan-100000' % k
    emit(A, pid, new(d), 'Whisper Vulkan fp16, second re-export at HF tag v1.1.0-dev (commit c05c61937)'); ids.append(pid)
order(A, 'order-s23.txt', ids)
# smoke: 3 FLEURS clips per new file
d = json.load(open(S + 'measure-2026-12-09-whisperdev-stt-fleurs-android-vulkan-003000.json')); sm = []
for q in ['fp16', 'int8']:
    e = json.loads(json.dumps(d)); e['steps'][0]['modelId'] = 'whisper-base.en-rne-vulkan-%s-v110dev2' % q; e['steps'][0]['inputs'] = e['steps'][0]['inputs'][:3]
    pid = 'measure-2026-12-11-whispervk-smoke-%s-100000' % q; emit(A, pid, e, 'smoke, 3 clips'); sm.append(pid)
order(A, 'order-s23-smoke.txt', sm)
# B
B = '2026-12-11-rne-whisper-vulkan-recheck'; S = R + '2026-12-09-rne-whisper-vulkan-check/plans/'; ids = []
for name in ['order-s23.txt', 'order-s23-int8.txt', 'order-s23-lsgain.txt']:      # fp16 first, then int8, then fp16 LibriSpeech gain: order of 2026-12-09
    for line in open(S + name):
        src = line.split()[1]
        if 'xnnpack' in src: continue
        d = json.load(open(S + src + '.json'))
        pid = re.sub(r'-\d{6}$', '-100000', src.replace('2026-12-09-vkcheck', '2026-12-11-vkrecheck'))
        emit(B, pid, new(d) if '-new-' in src else d, 'Vulkan recheck for PR #1688, second re-export'); ids.append(pid)
order(B, 'order-s23.txt', ids)
