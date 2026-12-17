#!/usr/bin/env python3
# Scores a run directory one plan at a time and adds per-plan speed, memory, error and thermal summaries.
# `score.py all` groups results by adapter, model, backend and device, which merges plans that differ only in load
# options (for example the two RunAnywhere structured-output modes). Usage, from the repository root:
#   python3 -I bench/tools/phone-kit/score-by-plan.py <run name> [--tasks t1,t2]
# Writes bench/results/runs/<run>/scores-by-plan.json and prints one line per plan and subset.
import collections, glob, json, os, shutil, statistics, subprocess, sys, tempfile
run = sys.argv[1]; tasks = sys.argv[sys.argv.index('--tasks') + 1] if '--tasks' in sys.argv else None
RUN = 'bench/results/runs/' + run; SC = 'bench/tools/scoring'
med = lambda v: round(statistics.median(v), 2) if v else None
plans = collections.defaultdict(list)
for f in glob.glob(RUN + '/*/measure-*__*.json'):
    plans[(f.split('/')[-2], os.path.basename(f).split('__')[0])].append(f)
out = []
for (dev, plan), files in sorted(plans.items()):
    tmp = tempfile.mkdtemp(); d = os.path.join(tmp, dev); os.makedirs(d)
    for f in files: os.symlink(os.path.abspath(f), os.path.join(d, os.path.basename(f)))
    for side in ('vectors', 'tts-audio'):
        if os.path.isdir(os.path.join(RUN, dev, side)): os.symlink(os.path.abspath(os.path.join(RUN, dev, side)), os.path.join(d, side))
    rep = os.path.join(tmp, 'scores.json')
    cmd = [SC + '/.venv/bin/python', '-I', SC + '/score.py', 'all', '--runs', tmp, '--out', rep] + (['--tasks', tasks] if tasks else [])
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    entries = json.load(open(rep))['entries']
    res = [json.load(open(f)) for f in files]; ok = [r for r in res if not r.get('error')]
    t = lambda k: [r['timing'][k] for r in ok if r['timing'].get(k) is not None]
    th = glob.glob('%s/%s/thermal/%s/*' % (RUN, dev, plan)); thermal = json.load(open(th[0])) if th else {}
    mem = [m for m in [(r.get('memory') or {}).get('peakMb') for r in ok] if m]
    rec = {'device': dev, 'planId': plan, 'adapterId': res[0]['adapterId'], 'toolVersion': res[0].get('toolVersion'), 'modelId': (res[0].get('model') or {}).get('id'),
           'backend': (ok[0] if ok else res[0]).get('backend', {}).get('kind'), 'loadOpts': (res[0].get('input') or {}).get('loadOpts'),
           'results': len(res), 'errors': len(res) - len(ok), 'errorMessages': dict(collections.Counter((r['error'].get('message') or '')[:100] for r in res if r.get('error'))),
           'e2eMsMedian': med(t('e2eMs')), 'ttftMsMedian': med(t('ttftMs')), 'loadColdMs': med(t('loadColdMs')), 'peakMemoryMbMedian': med(mem),
           'thermal': {'start': (thermal.get('start') or {}).get('state'), 'end': (thermal.get('end') or {}).get('state')},
           'scores': [{'task': e['task'], 'dataset': e['dataset'], 'subset': e['subset'], 'n': e['n'], 'primaryMetric': e['primaryMetric'],
                       'metrics': {k: {'value': v.get('value'), 'ci95': v.get('ci95')} for k, v in e['metrics'].items()}, 'flags': e.get('flags')} for e in entries]}
    out.append(rec); shutil.rmtree(tmp)
    for s in rec['scores'] or [None]:
        pm = s and s['metrics'][s['primaryMetric']]
        print('%-18s %-52s %-10s n %3d err %3d e2e %8s ttft %7s mem %6s %s->%s | %s' % (dev[:18], plan.split(run[:10] + '-')[-1][:52], str(rec['backend']), rec['results'], rec['errors'], rec['e2eMsMedian'], rec['ttftMsMedian'],
              rec['peakMemoryMbMedian'], rec['thermal']['start'], rec['thermal']['end'],
              ('%s/%s %s %.3f %s' % (s['dataset'], s['subset'], s['primaryMetric'], pm['value'], [round(x, 3) for x in (pm.get('ci95') or [])])) if s and pm.get('value') is not None else 'not scored'))
json.dump({'run': run, 'note': 'one score.py pass per plan id', 'plans': out}, open(RUN + '/scores-by-plan.json', 'w'), indent=1, ensure_ascii=False)
