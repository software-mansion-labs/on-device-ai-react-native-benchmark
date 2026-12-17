import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { BenchResult } from '@bench/harness-ts';
import { consumeRunPlan, getEnv, loadPendingRunPlan, recordThermal, registry, runPlan, runSmokeAll } from './src/bench';
import { initBenchRoot } from '@bench/harness-ts/rn';
import { APP_VERSION, BENCH_VARIANT } from './src/variant';

type Status = 'idle' | 'running';

export default function App() {
  const [status, setStatus] = useState<Status>('idle');
  const [log, setLog] = useState<string[]>([]);
  const [progress, setProgress] = useState<string>('');
  const [results, setResults] = useState<BenchResult[]>([]);
  const [lastPath, setLastPath] = useState<string | null>(null);
  const [baselineMb, setBaselineMb] = useState<number | null>(null);
  const logRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const appendLog = useCallback((m: string) => {
    setLog((prev) => [...prev.slice(-200), m]);
  }, []);
  const env = getEnv(appendLog);
  const adapters = registry.list(env.phone.platform);

  const events = {
    onItemStart: (i: { index: number; total: number; adapterId: string; inputId: string; warmup: boolean }) =>
      setProgress(`${i.index + 1}/${i.total} ${i.adapterId} ${i.inputId}${i.warmup ? ' (warmup)' : ''}`),
    onResult: (r: BenchResult, path: string | null) => {
      setResults((prev) => [r, ...prev].slice(0, 50));
      if (path) setLastPath(path);
    },
    onDownloadProgress: (modelId: string, file: string, written: number, total: number) =>
      setProgress(`downloading ${modelId}/${file} ${(written / 1e6).toFixed(1)}/${(total / 1e6).toFixed(1)} MB`),
  };

  const run = useCallback(
    async (fn: () => Promise<BenchResult[]>) => {
      if (status === 'running') return;
      setStatus('running');
      try {
        await fn();
      } catch (e) {
        appendLog(`[fatal] ${String(e)}`);
      } finally {
        setStatus('idle');
        setProgress('');
      }
    },
    [status, appendLog],
  );

  // Headless mode: a run plan dropped by the host driver is executed on launch without touching the screen.
  useEffect(() => {
    (async () => {
      try {
        // C7: resolve the bench root first (Android: external files dir if the driver created it).
        await initBenchRoot();
        if (env.memory) {
          const mb = await env.memory.sample();
          setBaselineMb(mb);
          const path = env.fs.join(env.resultsDir, `memory-baseline-${env.phone.platform}.json`);
          await env.fs.mkdirp(env.resultsDir);
          await env.fs.writeText(path, JSON.stringify({ metric: env.memory.metric, baselineMb: mb, phone: env.phone, appVersion: APP_VERSION, ts: new Date().toISOString() }, null, 2));
          appendLog(`memory baseline (no model): ${mb.toFixed(1)} MB ${env.memory.metric}`);
        } else {
          appendLog('memory probe unavailable');
        }
        const plan = await loadPendingRunPlan(env);
        if (!plan) {
          appendLog(`ready: ${adapters.length} adapter(s), variant ${BENCH_VARIANT}, results in ${env.resultsDir}`);
          return;
        }
        appendLog(`run plan found: ${plan.planId} (${plan.mode}, ${plan.steps.length} steps)`);
        await run(async () => {
          await recordThermal(env, plan.planId, 'start');
          const out = await runPlan(env, plan, events);
          await recordThermal(env, plan.planId, 'end');
          await consumeRunPlan(env, plan);
          appendLog(`run plan ${plan.planId} done: ${out.length} result(s)`);
          return out;
        });
      } catch (e) {
        appendLog(`[runplan] ${String(e)}`);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const last = results[0];

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Text style={styles.title}>Bench · {BENCH_VARIANT}</Text>
      <Text style={styles.sub}>
        {env.phone.model} · {env.phone.os} {env.phone.osVersion}{env.phone.isSimulator ? ' · simulator' : ''} · app {APP_VERSION}{baselineMb != null ? ` · ${baselineMb.toFixed(0)} MB ${env.memory?.metric}` : ''}
      </Text>

      <View style={styles.row}>
        <Pressable
          testID="smoke-all"
          accessibilityLabel="Smoke all"
          style={[styles.button, status === 'running' && styles.buttonDisabled]}
          disabled={status === 'running'}
          onPress={() => run(() => runSmokeAll(env, events))}
        >
          <Text style={styles.buttonText}>Smoke all ({adapters.length})</Text>
        </Pressable>
        {status === 'running' && <ActivityIndicator style={{ marginLeft: 12 }} />}
      </View>
      {progress ? <Text style={styles.progress}>{progress}</Text> : null}

      <Text style={styles.section}>Adapters</Text>
      <View style={styles.list}>
        {adapters.map((a) => {
          const r = results.find((x) => x.adapterId === a.id);
          return (
            <Pressable
              key={a.id}
              testID={`adapter-${a.id}`}
              accessibilityLabel={`Smoke ${a.id}`}
              disabled={status === 'running'}
              onPress={() => run(() => runSmokeAll(env, events, [a.id]))}
              style={styles.item}
            >
              <Text style={styles.itemTitle}>{a.id}</Text>
              <Text style={styles.itemSub}>
                {a.tool}@{a.toolVersion} · {a.family} · model {a.defaultModelId}
              </Text>
              {r ? (
                <Text style={[styles.badge, r.sanity === 'pass' ? styles.pass : styles.fail]}>
                  {r.sanity} · {r.timing.e2eMs.toFixed(0)} ms · {r.backend.kind}
                  {r.error ? ` · ${r.error.message}` : ''}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.section}>Last result{lastPath ? ` · ${lastPath.replace(env.resultsDir, '…')}` : ''}</Text>
      <ScrollView style={styles.box}>
        <Text style={styles.mono} testID="last-result">
          {last ? JSON.stringify({ ...last, output: typeof last.output === 'string' ? last.output.slice(0, 500) : last.output }, null, 1) : '—'}
        </Text>
      </ScrollView>

      <Text style={styles.section}>Log</Text>
      <ScrollView style={styles.box} ref={logRef} onContentSizeChange={() => logRef.current?.scrollToEnd({ animated: false })}>
        <Text style={styles.mono}>{log.join('\n')}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 60, paddingHorizontal: 16, paddingBottom: 24 },
  title: { fontSize: 22, fontWeight: '700' },
  sub: { fontSize: 12, color: '#555', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  button: { backgroundColor: '#1d4ed8', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '600' },
  progress: { fontSize: 12, color: '#1d4ed8', marginTop: 6 },
  section: { marginTop: 14, marginBottom: 4, fontSize: 13, fontWeight: '700', color: '#333' },
  list: { gap: 6 },
  item: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 8 },
  itemTitle: { fontWeight: '600' },
  itemSub: { fontSize: 11, color: '#666' },
  badge: { marginTop: 4, fontSize: 11, fontWeight: '600' },
  pass: { color: '#15803d' },
  fail: { color: '#b91c1c' },
  box: { flex: 1, borderWidth: 1, borderColor: '#eee', borderRadius: 8, padding: 6, backgroundColor: '#fafafa' },
  mono: { fontFamily: 'Menlo', fontSize: 10, color: '#222' },
});
