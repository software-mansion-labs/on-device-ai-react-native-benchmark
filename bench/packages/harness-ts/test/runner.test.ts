import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { AdapterRegistry, DummyEchoAdapter, buildSmokePlan, bytesToBase64, executePlan, expandPlan, parseRunPlan, resetLoadHistory, resolveInputPaths } from '../src/index';
import type { PlanInput } from '../src/index';
import type { RunOpts } from '../src/index';
import { MemFs, fakeEnv, fakeManifest } from './fakes';

const require = createRequire(import.meta.url);
const { createValidators } = require('@bench/schema');
const validators = createValidators();

function setup() {
  resetLoadHistory();
  const fs = new MemFs();
  const env = fakeEnv(fs);
  const manifest = fakeManifest(fs);
  const registry = new AdapterRegistry().register(new DummyEchoAdapter(0));
  return { fs, env, manifest, registry };
}

test('smoke plan with the dummy adapter writes one schema-valid JSON per adapter', async () => {
  const { fs, env, manifest, registry } = setup();
  const plan = buildSmokePlan(registry, 'ios', { planId: 'smoke-test' });
  assert.ok(validators.runplan(plan), JSON.stringify(validators.runplan.errors));

  const results = await executePlan(plan, registry, manifest, env);
  assert.equal(results.length, 1);
  const r = results[0];
  assert.equal(r.sanity, 'pass');
  assert.equal(r.mode, 'smoke');
  assert.equal(r.repeat, undefined, 'smoke results carry no repeat block');
  assert.equal(r.memory, undefined, 'smoke results carry no memory block');
  assert.ok(r.timing.e2eMs > 0);
  assert.ok((r.timing.ttftMs ?? 0) > 0, 'TTFT stamped from onPartial');
  assert.ok((r.timing.loadWarmMs ?? 0) > 0);
  assert.equal(r.backend.kind, 'cpu');
  assert.equal(r.model.sha256, manifest.models['dummy-echo'].files[0].sha256);
  assert.ok(validators.result(r), JSON.stringify(validators.result.errors, null, 2));

  const written = [...fs.files.keys()].filter((p) => p.startsWith('/results/'));
  assert.deepEqual(written, [`/results/smoke-test/${r.runId}.json`]);
  const onDisk = JSON.parse(fs.files.get(written[0])!);
  assert.ok(validators.result(onDisk));
  assert.equal(fs.downloads, 1, 'model downloaded once');
});

test('second run reuses the downloaded model (size check only)', async () => {
  const { env, manifest, registry, fs } = setup();
  const plan = buildSmokePlan(registry, 'ios', { planId: 'p' });
  await executePlan(plan, registry, manifest, env, {}, { write: false });
  await executePlan(plan, registry, manifest, env, {}, { write: false });
  assert.equal(fs.downloads, 1);
});

test('sha256 mismatch is reported as a download error, not a crash', async () => {
  const { env, manifest, registry } = setup();
  manifest.models['dummy-echo'].files[0].sha256 = 'a'.repeat(64);
  const plan = buildSmokePlan(registry, 'ios', { planId: 'p' });
  const [r] = await executePlan(plan, registry, manifest, env, {}, { write: false });
  assert.equal(r.sanity, 'fail');
  assert.equal(r.error?.phase, 'download');
  assert.match(r.error?.message ?? '', /sha256 mismatch/);
  assert.ok(validators.result(r), JSON.stringify(validators.result.errors));
});

test('measure mode: warmups, repeats and interleaving produce the expected order and repeat blocks', async () => {
  const { env, manifest, registry } = setup();
  registry.register(Object.assign(new DummyEchoAdapter(0), { id: 'dummy2/llm' }));
  const plan = parseRunPlan({
    schemaVersion: '1.0.0', planId: 'measure-test', mode: 'measure',
    settings: { warmups: 1, repeats: 2, interleave: true, measureMemory: true, disposeSettleMs: 0 },
    steps: [
      { adapterId: 'dummy/llm', modelId: 'dummy-echo', inputs: [{ id: 'q1', text: 'one' }] },
      { adapterId: 'dummy2/llm', modelId: 'dummy-echo', backend: 'cpu', inputs: [{ id: 'q1', text: 'one' }, { id: 'q2', text: 'two' }] },
    ],
  });
  assert.ok(validators.runplan(plan), JSON.stringify(validators.runplan.errors));
  const order = expandPlan(plan).map((w) => `${w.step.adapterId}:${w.inputIndex}:r${w.repeatIndex}`);
  assert.deepEqual(order, [
    'dummy/llm:0:r0', 'dummy2/llm:0:r0', 'dummy2/llm:1:r0',
    'dummy/llm:0:r1', 'dummy2/llm:0:r1', 'dummy2/llm:1:r1',
    'dummy/llm:0:r2', 'dummy2/llm:0:r2', 'dummy2/llm:1:r2',
  ]);
  const memEnv = fakeEnv(env.fs as MemFs, true);
  const results = await executePlan(plan, registry, manifest, memEnv, {}, { write: false });
  assert.equal(results.length, 9);
  assert.deepEqual(results.map((r) => r.repeat?.warmup), [true, true, true, false, false, false, false, false, false]);
  assert.equal(results[2].output, 'echo: two');
  assert.equal(results[1].backend.requested, 'cpu');
  assert.equal(results[0].memory?.baselineMb, 100);
  assert.equal(results[8].memory?.disposedMb, 100, 'disposed memory sampled after the last unload');
  assert.equal(results[0].sanity, 'skipped', 'non-smoke inputs have no sanity check');
  for (const r of results) assert.ok(validators.result(r), JSON.stringify(validators.result.errors));
});

test('parseRunPlan rejects malformed plans', () => {
  assert.throws(() => parseRunPlan({ schemaVersion: '0.9', planId: 'x', mode: 'smoke', steps: [] }), /schemaVersion/);
  assert.throws(() => parseRunPlan({ schemaVersion: '1.0.0', planId: 'x', mode: 'smoke', steps: [] }), /steps empty/);
  assert.throws(() => parseRunPlan({ schemaVersion: '1.0.0', planId: 'x', mode: 'smoke', steps: [{ adapterId: 'a', modelId: 'm', inputs: [{}] }] }), /id missing/);
});

test('beforeRun hook runs before every run and outside the timed window', async () => {
  const { env, manifest, registry } = setup();
  const calls: string[] = [];
  const a = Object.assign(new DummyEchoAdapter(0), {
    id: 'hooked/llm',
    beforeRun: async () => { calls.push('before'); await new Promise((r) => setTimeout(r, 5)); },
  });
  registry.register(a);
  const plan = parseRunPlan({
    schemaVersion: '1.0.0', planId: 'hook', mode: 'measure', settings: { warmups: 0, repeats: 2, interleave: false, measureMemory: false },
    steps: [{ adapterId: 'hooked/llm', modelId: 'dummy-echo', inputs: [{ id: 'q', text: 'x' }] }],
  });
  const results = await executePlan(plan, registry, manifest, env, {}, { write: false });
  assert.equal(calls.length, 2);
  // fake clock advances 1.5 ms per now() call; the hook's real sleep must not inflate e2eMs
  for (const r of results) assert.ok(r.timing.e2eMs < 10, `e2e ${r.timing.e2eMs}`);
});

test('run id carries the model id (and the requested backend): two steps of one adapter do not overwrite each other (B5 h)', async () => {
  const { fs, env, manifest, registry } = setup();
  manifest.models['dummy-echo-b'] = { ...manifest.models['dummy-echo'], name: 'Dummy echo B' };
  const plan = parseRunPlan({
    schemaVersion: '1.0.0', planId: 'two-models', mode: 'smoke',
    steps: [
      { adapterId: 'dummy/llm', modelId: 'dummy-echo', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] },
      { adapterId: 'dummy/llm', modelId: 'dummy-echo-b', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] },
      { adapterId: 'dummy/llm', modelId: 'dummy-echo-b', backend: 'gpu', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] },
    ],
  });
  const results = await executePlan(plan, registry, manifest, env);
  assert.deepEqual(results.map((r) => r.runId), [
    'two-models__dummy_llm__dummy-echo__smoke-echo__r0',
    'two-models__dummy_llm__dummy-echo-b__smoke-echo__r0',
    'two-models__dummy_llm__dummy-echo-b.gpu__smoke-echo__r0',
  ]);
  const written = [...fs.files.keys()].filter((p) => p.startsWith('/results/two-models/'));
  assert.equal(written.length, 3);
  for (const r of results) assert.ok(validators.result(r), JSON.stringify(validators.result.errors));
});

test('a step with an unregistered adapter is skipped, the rest of the plan runs (C7)', async () => {
  const { env, manifest, registry } = setup();
  const plan = parseRunPlan({
    schemaVersion: '1.0.0', planId: 'missing-adapter', mode: 'smoke',
    steps: [
      { adapterId: 'not-in-this-binary/llm', modelId: 'dummy-echo', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] },
      { adapterId: 'dummy/llm', modelId: 'dummy-echo', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] },
    ],
  });
  const results = await executePlan(plan, registry, manifest, env, {}, { write: false });
  assert.deepEqual(results.map((r) => r.adapterId), ['dummy/llm']);
});

test('measure mode load policy: first load of a triple = loadColdMs, reloads = loadWarmMs (C6 f)', async () => {
  const { env, manifest, registry } = setup();
  registry.register(Object.assign(new DummyEchoAdapter(0), { id: 'dummy2/llm' }));
  const plan = parseRunPlan({
    schemaVersion: '1.0.0', planId: 'load-policy', mode: 'measure',
    settings: { warmups: 1, repeats: 2, interleave: true, measureMemory: false },
    steps: [
      { adapterId: 'dummy/llm', modelId: 'dummy-echo', inputs: [{ id: 'q1', text: 'one' }, { id: 'q2', text: 'two' }] },
      { adapterId: 'dummy2/llm', modelId: 'dummy-echo', inputs: [{ id: 'q1', text: 'one' }] },
    ],
  });
  const results = await executePlan(plan, registry, manifest, env, {}, { write: false });
  assert.equal(results.length, 9);
  const a = results.filter((r) => r.adapterId === 'dummy/llm');
  const cold = a[0].timing.loadColdMs;
  assert.ok(cold != null && cold > 0);
  for (const r of results) {
    assert.ok(r.timing.loadColdMs != null, 'every measure result carries loadColdMs');
    assert.equal(typeof r.repeat?.index, 'number');
    assert.ok(validators.result(r), JSON.stringify(validators.result.errors));
  }
  for (const r of a) assert.equal(r.timing.loadColdMs, cold, 'cold load stays the first load');
  // block 0: no reload yet; blocks 1, 2: the interleaving unloaded and reloaded the step
  assert.deepEqual(a.map((r) => r.timing.loadWarmMs != null), [false, false, true, true, true, true]);
  // a second plan in the same process: the triple is warm from its first load
  const again = await executePlan({ ...plan, planId: 'load-policy-2' }, registry, manifest, env, {}, { write: false });
  assert.equal(again[0].timing.loadColdMs, cold);
  assert.ok(again[0].timing.loadWarmMs != null);
  // a different backend is a different triple
  const gpu = await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'load-policy-3', mode: 'measure', settings: { warmups: 0, repeats: 1 },
    steps: [{ adapterId: 'dummy/llm', modelId: 'dummy-echo', backend: 'gpu', inputs: [{ id: 'q1', text: 'one' }] }],
  }), registry, manifest, env, {}, { write: false });
  assert.notEqual(gpu[0].timing.loadColdMs, null);
  assert.equal(gpu[0].timing.loadWarmMs, null);
});

test('smoke mode keeps one load = loadWarmMs and no loadColdMs; library loadMs replaces the JS time', async () => {
  const { env, manifest, registry } = setup();
  const native = Object.assign(new DummyEchoAdapter(0), { id: 'native/llm' });
  const run0 = native.run.bind(native);
  native.run = async (i: string, o: RunOpts) => { const r = await run0(i, o); r.meta.loadMs = 42; return r; };
  registry.register(native);
  const smoke = await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 's', mode: 'smoke',
    steps: [{ adapterId: 'dummy/llm', modelId: 'dummy-echo', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] },
            { adapterId: 'native/llm', modelId: 'dummy-echo', inputs: [{ id: 'smoke-echo', payload: { smoke: true } }] }],
  }), registry, manifest, env, {}, { write: false });
  assert.ok((smoke[0].timing.loadWarmMs ?? 0) > 0);
  assert.equal(smoke[0].timing.loadColdMs, undefined);
  assert.equal(smoke[1].timing.loadWarmMs, 42);
  const m = await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'm', mode: 'measure', settings: { warmups: 0, repeats: 1 },
    steps: [{ adapterId: 'native/llm', modelId: 'dummy-echo', backend: 'cpu', inputs: [{ id: 'q', text: 'x' }] }],
  }), registry, manifest, env, {}, { write: false });
  assert.equal(m[0].timing.loadColdMs, 42);
  assert.equal(m[0].timing.loadWarmMs, null);
});

test('runOpts carries mode, runId and writeArtifact (side files under results/<planId>/<subdir>/)', async () => {
  const { fs, env, manifest, registry } = setup();
  let seen: RunOpts | null = null;
  const a = Object.assign(new DummyEchoAdapter(0), { id: 'vec/embed' });
  const run0 = a.run.bind(a);
  a.run = async (i: string, o: RunOpts) => {
    seen = o;
    const r = await run0(i, o);
    const path = await o.writeArtifact!('vectors', `${o.runId}.f32`, new Uint8Array(new Float32Array([1, 2.5]).buffer));
    return { ...r, output: { vectorsPath: path } as unknown as string, meta: { ...r.meta, params: { ttftBasis: 'none' } } };
  };
  registry.register(a);
  const [r] = await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'art', mode: 'measure', settings: { warmups: 0, repeats: 1 },
    steps: [{ adapterId: 'vec/embed', modelId: 'dummy-echo', inputs: [{ id: 'scifact:doc-1', text: 'x' }] }],
  }), registry, manifest, env);
  assert.equal(seen!.mode, 'measure');
  assert.equal(seen!.runId, r.runId);
  const path = `/results/art/vectors/${r.runId}.f32`;
  assert.deepEqual((r.output as { vectorsPath: string }).vectorsPath, path);
  assert.equal(fs.bytes.get(path)?.length, 8);
  assert.equal(r.timing.ttftMs, null, "ttftBasis 'none' forces ttftMs null even when onPartial fired");
});

test('relative uri / payload.image resolve against the bench root; absolute, scheme and bare names stay (D0)', async () => {
  const root = '/var/mobile/Documents/bench/';
  assert.equal(resolveInputPaths({ id: 'a', uri: 'data/librispeech/test-clean/1.wav' }, root).uri, '/var/mobile/Documents/bench/data/librispeech/test-clean/1.wav');
  assert.equal(resolveInputPaths({ id: 'a', uri: './data/x/y.jpg' }, root).uri, '/var/mobile/Documents/bench/data/x/y.jpg');
  for (const uri of ['/abs/x.wav', 'file:///abs/x.wav', 'https://h/x.jpg', 'image', 'asset:/x/y']) {
    assert.equal(resolveInputPaths({ id: 'a', uri }, root).uri, uri);
  }
  const inp: PlanInput = { id: 'b', text: 'q', payload: { image: 'data/coco/val2017/1.jpg', roi: [0, 0, 1, 1] } };
  const r = resolveInputPaths(inp, root);
  assert.deepEqual(r.payload, { image: '/var/mobile/Documents/bench/data/coco/val2017/1.jpg', roi: [0, 0, 1, 1] });
  assert.equal((inp.payload as { image: string }).image, 'data/coco/val2017/1.jpg', 'plan input is not mutated');

  // through the runner: decodeInput and beforeRun see the resolved path; smoke inputs are untouched
  const { env, manifest, registry } = setup();
  env.benchRoot = '/bench';
  const seen: PlanInput[] = [];
  const before: unknown[] = [];
  const a = Object.assign(new DummyEchoAdapter(0), {
    id: 'paths/stt',
    decodeInput: (i: PlanInput) => { seen.push(i); return i.uri ?? i.id; },
    beforeRun: async (decoded?: string) => { before.push(decoded); },
  });
  registry.register(a);
  await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'paths', mode: 'measure', settings: { warmups: 0, repeats: 1 },
    steps: [{ adapterId: 'paths/stt', modelId: 'dummy-echo', inputs: [
      { id: 'librispeech:1', dataset: 'librispeech', uri: 'data/librispeech/test-clean/1.wav' },
      { id: 'smoke-x', uri: 'data/should/not/resolve.wav', payload: { smoke: true } },
    ] }],
  }), registry, manifest, env, {}, { write: false });
  assert.equal(seen.length, 1, 'smoke input does not go through decodeInput');
  assert.equal(seen[0].uri, '/bench/data/librispeech/test-clean/1.wav');
  assert.deepEqual(before[0], '/bench/data/librispeech/test-clean/1.wav', 'beforeRun receives the decoded input');

  // without env.benchRoot the parent of modelsDir is used
  const s2 = setup();
  s2.env.modelsDir = '/root/bench/models';
  const seen2: PlanInput[] = [];
  s2.registry.register(Object.assign(new DummyEchoAdapter(0), { id: 'paths2/stt', decodeInput: (i: PlanInput) => { seen2.push(i); return i.id; } }));
  await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'paths2', mode: 'measure', settings: { warmups: 0, repeats: 1 },
    steps: [{ adapterId: 'paths2/stt', modelId: 'dummy-echo', inputs: [{ id: 'coco:1', uri: 'data/coco/1.jpg' }] }],
  }), s2.registry, s2.manifest, s2.env, {}, { write: false }).catch(() => {});
  assert.equal(seen2[0]?.uri, '/root/bench/data/coco/1.jpg');
});

test('bytesToBase64 matches Node Buffer', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 100, 70000]) {
    const b = new Uint8Array(n).map((_, i) => (i * 37 + 11) & 255);
    assert.equal(bytesToBase64(b), Buffer.from(b).toString('base64'));
  }
});

/* ---------- dispose / memory / error results (D1 pilot follow-up) ---------- */

/** Fake process footprint: base + what the loaded adapters hold + what leaky ones left behind. */
class FakeHeap {
  mb = 100;
  probe = { metric: 'phys_footprint' as const, sample: async () => this.mb };
}

/** Adapter that allocates `sizeMb` on load, peaks `+runMb` during run, and frees all but `leakMb` on an async unload. */
function heapAdapter(id: string, heap: FakeHeap, trace: string[], o: { sizeMb: number; runMb?: number; leakMb?: number; failLoad?: (n: number) => boolean }) {
  const a = new DummyEchoAdapter(0);
  let loads = 0;
  let held = false;
  return Object.assign(a, {
    id,
    load: async () => {
      loads++;
      trace.push(`load:${id}`);
      if (o.failLoad?.(loads)) throw new Error(`${id}: Failed to load model`);
      await new Promise((r) => setTimeout(r, 2));
      heap.mb += o.sizeMb;
      held = true;
      (a as unknown as { model: unknown }).model = {};
    },
    run: async (input: string, opts: RunOpts) => {
      heap.mb += o.runMb ?? 0;
      await new Promise((r) => setTimeout(r, 30));
      opts.onPartial?.('x');
      heap.mb -= o.runMb ?? 0;
      return { output: `echo: ${input}`, meta: { backend: { kind: 'metal' as const, evidence: 'library-reported' as const, detail: 'fake' } } };
    },
    unload: async () => {
      trace.push(`unload-start:${id}`);
      await new Promise((r) => setTimeout(r, 10));
      if (held) heap.mb -= o.sizeMb - (o.leakMb ?? 0);
      held = false;
      trace.push(`unload-end:${id}`);
    },
  });
}

test('the runner awaits dispose of the previous step before loading the next model', async () => {
  const { env, manifest, registry } = setup();
  const heap = new FakeHeap();
  const trace: string[] = [];
  registry.register(heapAdapter('a/llm', heap, trace, { sizeMb: 1000 }));
  registry.register(heapAdapter('b/llm', heap, trace, { sizeMb: 500 }));
  await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'dispose-order', mode: 'measure', settings: { warmups: 0, repeats: 2, interleave: true, disposeSettleMs: 0 },
    steps: [
      { adapterId: 'a/llm', modelId: 'dummy-echo', inputs: [{ id: 'q', text: 'x' }] },
      { adapterId: 'b/llm', modelId: 'dummy-echo', inputs: [{ id: 'q', text: 'x' }] },
    ],
  }), registry, manifest, { ...env, memory: heap.probe }, {}, { write: false });
  assert.deepEqual(trace, [
    'load:a/llm', 'unload-start:a/llm', 'unload-end:a/llm',
    'load:b/llm', 'unload-start:b/llm', 'unload-end:b/llm',
    'load:a/llm', 'unload-start:a/llm', 'unload-end:a/llm',
    'load:b/llm', 'unload-start:b/llm', 'unload-end:b/llm',
  ]);
  assert.equal(heap.mb, 100, 'everything released at the end');
});

test('memory: per-step baseline, peak >= loaded, disposedMb on every result of the load, memoryNote after a leaky dispose', async () => {
  const { fs, env, manifest, registry } = setup();
  const heap = new FakeHeap();
  const trace: string[] = [];
  registry.register(heapAdapter('leaky/llm', heap, trace, { sizeMb: 2000, runMb: 300, leakMb: 1500 }));
  registry.register(heapAdapter('clean/llm', heap, trace, { sizeMb: 800, runMb: 100 }));
  const plan = parseRunPlan({
    schemaVersion: '1.0.0', planId: 'mem', mode: 'measure',
    settings: { warmups: 0, repeats: 1, interleave: true, measureMemory: true, memorySampleMs: 5, disposeSettleMs: 0 },
    steps: [
      { adapterId: 'leaky/llm', modelId: 'dummy-echo', inputs: [{ id: 'q1', text: 'x' }, { id: 'q2', text: 'y' }] },
      { adapterId: 'clean/llm', modelId: 'dummy-echo', inputs: [{ id: 'q1', text: 'x' }, { id: 'q2', text: 'y' }] },
    ],
  });
  assert.ok(validators.runplan(plan), JSON.stringify(validators.runplan.errors));
  const results = await executePlan(plan, registry, manifest, { ...env, memory: heap.probe });
  const [l1, l2, c1, c2] = results;
  // leaky step: baseline 100, loaded 2100, peak includes the run spike, disposed 100 + 1500 leak
  for (const r of [l1, l2]) {
    assert.equal(r.memory?.baselineMb, 100);
    assert.equal(r.memory?.loadedMb, 2100);
    assert.equal(r.memory?.peakMb, 2400, 'run spike sampled');
    assert.equal(r.memory?.disposedMb, 1600, 'disposedMb written into every result of the load');
    assert.ok((r.memory?.peakSamples ?? 0) >= 3);
    assert.equal(r.input.params?.memoryNote, undefined);
  }
  assert.ok((l1.memory?.disposeWaitMs ?? 0) > 0, 'residual > 512 MB: polled before sampling disposedMb');
  // next step: baseline per step (= the leaked footprint), note from the guard
  for (const r of [c1, c2]) {
    assert.equal(r.memory?.baselineMb, 1600);
    assert.equal(r.memory?.loadedMb, 2400);
    assert.ok((r.memory?.peakMb ?? 0) >= (r.memory?.loadedMb ?? Infinity), 'peak >= loaded');
    assert.equal(r.memory?.disposedMb, 1600);
    assert.match(String(r.input.params?.memoryNote), /leaky\/llm dummy-echo left 1500 MB above its baseline/);
  }
  // the rewritten files carry disposedMb too
  const onDisk = JSON.parse(fs.files.get(`/results/mem/${l1.runId}.json`)!);
  assert.equal(onDisk.memory.disposedMb, 1600);
  for (const r of results) assert.ok(validators.result(r), JSON.stringify(validators.result.errors, null, 2));
});

test('a failed load writes a result with requested backend, step backend kind, repeat info, and the adapter is cleaned up', async () => {
  const { env, manifest, registry } = setup();
  const heap = new FakeHeap();
  const trace: string[] = [];
  // loads 2 and 3 fail (block 1, both inputs retry the load)
  registry.register(heapAdapter('flaky/llm', heap, trace, { sizeMb: 1000, failLoad: (n) => n === 2 || n === 3 }));
  registry.register(heapAdapter('fresh/llm', heap, trace, { sizeMb: 1000, failLoad: () => true }));
  manifest.models['dummy-xnn'] = { ...manifest.models['dummy-echo'], backend: 'xnnpack' };
  const results = await executePlan(parseRunPlan({
    schemaVersion: '1.0.0', planId: 'fail', mode: 'measure', settings: { warmups: 0, repeats: 3, interleave: true, disposeSettleMs: 0 },
    steps: [
      { adapterId: 'flaky/llm', modelId: 'dummy-echo', backend: 'metal', inputs: [{ id: 'q1', text: 'x' }, { id: 'q2', text: 'y' }] },
      { adapterId: 'fresh/llm', modelId: 'dummy-echo', backend: 'gpu', inputs: [{ id: 'q1', text: 'x' }] },
      { adapterId: 'fresh/llm', modelId: 'dummy-xnn', inputs: [{ id: 'q1', text: 'x' }] },
    ],
  }), registry, manifest, { ...env, memory: heap.probe }, {}, { write: false });
  const flaky = results.filter((r) => r.adapterId === 'flaky/llm');
  assert.deepEqual(flaky.map((r) => r.error?.phase ?? 'ok'), ['ok', 'ok', 'load', 'load', 'ok', 'ok']);
  for (const r of flaky) {
    assert.equal(r.backend.kind, 'metal');
    assert.equal(r.backend.requested, 'metal');
    assert.equal(typeof r.repeat?.index, 'number');
  }
  const failed = flaky[2];
  assert.deepEqual(failed.repeat, { index: 1, warmup: false, block: 1 });
  assert.match(failed.backend.detail ?? '', /copied from the last successful result/);
  assert.equal(failed.memory?.loadedMb, null);
  assert.equal(typeof failed.memory?.disposedMb, 'number');
  // never-successful steps: kind from the step backend, else from the manifest backend
  const fresh = results.filter((r) => r.adapterId === 'fresh/llm');
  assert.deepEqual(fresh.map((r) => [r.backend.kind, r.backend.requested ?? null]), [
    ['gpu', 'gpu'], ['xnnpack', null], ['gpu', 'gpu'], ['xnnpack', null], ['gpu', 'gpu'], ['xnnpack', null],
  ]);
  // unload is called after each failed load (partial native state)
  assert.equal(trace.filter((t) => t === 'unload-start:fresh/llm').length, 6);
  for (const r of results) assert.ok(validators.result(r), JSON.stringify(validators.result.errors, null, 2));
});
