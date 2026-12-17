#!/usr/bin/env python3
# Scores run 2026-12-11-wrapper-tools one plan at a time. `score.py all` on the whole run groups results by adapter, model
# and backend, which would merge the plans that differ only in load options (tool-name spelling, expo-local-llm parameter
# types) and the two expo-ai passes. Writes <run>/scores-by-plan.json and prints a table. Run from the repository root.
import collections, glob, json, os, shutil, statistics, subprocess, tempfile
RUN = 'bench/results/runs/2026-12-11-wrapper-tools'; SC = 'bench/tools/scoring'
files = collections.defaultdict(list)
for f in glob.glob(RUN + '/ios-iphone-17/measure-*.json'):
    files[os.path.basename(f).split('__')[0]].append(f)
out = []
med = lambda v: round(statistics.median(v)) if v else None
for plan in sorted(files):
    tmp = tempfile.mkdtemp(); os.makedirs(tmp + '/ios-iphone-17')
    for f in files[plan]: shutil.copy(f, tmp + '/ios-iphone-17/')
    rep = tmp + '/scores.json'
    subprocess.run([SC + '/.venv/bin/python', '-I', SC + '/score.py', 'all', '--runs', tmp, '--tasks', 'bfcl', '--out', rep], check=True, stdout=subprocess.DEVNULL)
    ent = {e['subset']: e for e in json.load(open(rep))['entries']}
    res = [json.load(open(f)) for f in files[plan]]
    ok = [r for r in res if not r.get('error')]
    par = lambda r: (r.get('input') or {}).get('params') or {}
    first = [par(r).get('timeToFirstCallMs') for r in ok if par(r).get('timeToFirstCallMs') is not None]
    calls0 = lambda r: [c for c in ((r.get('output') or {}).get('toolCalls') or []) if c.get('step', 0) == 0]
    errors = collections.Counter(((r['error'].get('message') or '')[:90]) for r in res if r.get('error'))
    load = (res[0].get('input') or {}).get('loadOpts') or {k: par(res[0]).get(k) for k in ('toolNamesSentToModel', 'paramTypes') if par(res[0]).get(k)}
    a = ent['all']
    out.append({
        'planId': plan, 'system': a['systemLabel'], 'settings': load, 'results': len(res), 'errors': len(res) - len(ok), 'errorMessages': dict(errors),
        'accuracy': {s: {'value': ent[s]['metrics']['accuracy']['value'], 'ci95': ent[s]['metrics']['accuracy']['ci95']} for s in ('all', 'simple', 'multiple')},
        'noCall': sum(1 for r in ok if not calls0(r)), 'moreThanOneCallInFirstTurn': sum(1 for r in ok if len(calls0(r)) > 1),
        'loopStopped': sum(1 for r in ok if par(r).get('loopStopped')),
        'e2eMsMedian': med([r['timing']['e2eMs'] for r in ok]), 'timeToFirstCallMsMedian': med(first),
        'peakMemoryMbMedian': med([m for m in [((r.get('memory') or {}).get('peakMb')) for r in ok] if m is not None]),
    })
    shutil.rmtree(tmp)
json.dump({'run': RUN, 'note': 'one score.py pass per plan id; 100 BFCL cases each (50 simple + 50 multiple)', 'plans': out}, open(RUN + '/scores-by-plan.json', 'w'), indent=1, ensure_ascii=False)
for o in out:
    a = o['accuracy']
    print('%-22s %-34s acc %3.0f%% [%2.0f, %2.0f]  s/m %3.0f/%3.0f  err %d  noCall %2d  >1 %d  stop %2d  e2e %5s  first %5s' % (
        o['planId'].split('-ios-')[1].rsplit('-', 1)[0], json.dumps(o['settings'])[:34], a['all']['value'] * 100, a['all']['ci95'][0] * 100, a['all']['ci95'][1] * 100,
        a['simple']['value'] * 100, a['multiple']['value'] * 100, o['errors'], o['noCall'], o['moreThanOneCallInFirstTurn'], o['loopStopped'], o['e2eMsMedian'], o['timeToFirstCallMsMedian']))
