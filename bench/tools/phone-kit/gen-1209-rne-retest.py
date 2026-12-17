#!/usr/bin/env python3
# RNE retests of 2026-12-09, same inputs and settings as the RNE 1.0.0 run (2026-12-07-rne-100):
#  A) 2026-12-09-rne-mlxfix: the MLX plans, unsplit, on iPhone build 1209m whose MLX backend is built from
#     software-mansion-labs/executorch PR #33 (cache limit 256 MB), to check the memory growth of issue #1687;
#  B) 2026-12-09-rne-whisper-dev: every Whisper base.en plan with the files re-exported at HF tag v1.1.0-dev
#     (react-native-executorch PR #1688, issue #1678); MLX bf16 added (plans derived from the MLX int8 ones).
import json, os, re
R = 'bench/results/runs/'; SRC = R + '2026-12-07-rne-100/plans/'
def load(n): return json.load(open(SRC + 'measure-' + n + '.json'))
def emit(run, pid, d, note):
    os.makedirs(R + run + '/plans', exist_ok=True)
    src = d['planId']; d['planId'] = pid; d['description'] = note + ' | source plan ' + src + ' | ' + d.get('description', '')
    json.dump(d, open('%s%s/plans/%s.json' % (R, run, pid), 'w'), indent=1, ensure_ascii=False)
def order(run, name, ids):
    open('%s%s/plans/%s' % (R, run, name), 'w').write(''.join('main %s\n' % i for i in ids)); print(run, name, len(ids))
# A
A = ['2026-12-07-rne100-d2-ios-qwen3-mlx-231500', '2026-12-07-rne100-chat-latency-ios-mlx-231500', '2026-12-08-rne100-gsm8k-ios-mlx-093000',
     '2026-12-07-rne100-structured-ios-mlx-builtin-231500', '2026-12-07-rne100-bfcl-ios-mlx-lenient-231500', '2026-12-08-rne100-ifeval-ios-mlx-093000',
     '2026-12-07-rne100-structured-ios-mlx-prompt-231500', '2026-12-08-rne100-bfcl-ios-mlx-hammer-lenient-093000',
     '2026-12-07-rne100-d2-ios-gemma-mlx-v0111-235500', '2026-12-07-rne100-vlm-ios-gemma-mlx-v0111-235500']
ids = []
for n in A:
    slug = re.sub(r'^2026-12-0\d-rne100-|-\d{6}$', '', n); pid = 'measure-2026-12-09-mlxfix-%s-003000' % slug
    emit('2026-12-09-rne-mlxfix', pid, load(n), 'MLX cache-limit fix retest (executorch fork PR #33), unsplit plan'); ids.append(pid)
order('2026-12-09-rne-mlxfix', 'order-ios.txt', ids)
# B
def sub(d, frm=None, to=None):
    for s in d['steps']:
        m = s['modelId']
        if frm and m == frm: m = to
        m = m.replace('-v100', '')
        assert m.startswith('whisper-base.en-rne-'), m
        s['modelId'] = m + '-v110dev'
    return d
W = {'ios': [], 'android': []}; live = {'ios': [], 'android': []}
names = sorted(f[8:-5] for f in os.listdir(SRC) if f.startswith('measure-') and '-c5-' not in f)
r2 = {n.replace('-r2-170000', '') for n in names if n.endswith('-r2-170000')}
for n in names:
    d = load(n)
    if not all('whisper-base.en-rne' in s['modelId'] for s in d['steps']): continue
    if 'sttlive-android' in n and n.endswith('-093000') and n[:-7] in r2: continue      # interrupted originals, r2 is the valid copy
    plat = 'ios' if '-ios-' in n else 'android'
    slug = re.sub(r'^2026-12-0\d-rne100-|-r2-170000$|-\d{6}$', '', n); pid = 'measure-2026-12-09-whisperdev-%s-003000' % slug
    emit('2026-12-09-rne-whisper-dev', pid, sub(d), 'Whisper re-export retest (HF tag v1.1.0-dev)')
    (live if 'sttlive' in n else W)[plat].append(pid)
    if 'mlx-int8' in n:
        pid = pid.replace('mlx-int8', 'mlx-bf16')
        emit('2026-12-09-rne-whisper-dev', pid, sub(load(n), 'whisper-base.en-rne-mlx-int8-v100', 'whisper-base.en-rne-mlx-bf16'), 'Whisper re-export retest (HF tag v1.1.0-dev), MLX bf16 on the MLX int8 plan')
        W[plat].append(pid)
key = lambda p: (0 if '-stt-ls-' in p else 1 if 'fleurs' in p else 2, p)
for plat in W:
    order('2026-12-09-rne-whisper-dev', 'order-%s.txt' % plat, sorted(W[plat], key=key) + sorted(live[plat]))
