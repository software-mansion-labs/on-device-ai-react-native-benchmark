import {
  buildSmokePlan,
  executePlan,
  parseRunPlan,
  type BenchResult,
  type HarnessEnv,
  type RunPlan,
  type RunnerEvents,
} from '@bench/harness-ts';
import { createRnEnv, getRunPlanPath, initBenchRoot } from '@bench/harness-ts/rn';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { createRegistry } from './adapters';
import { manifest } from './manifest';
import { APP_VERSION } from './variant';
import { createMemoryProbe } from './memory';
import { getThermalState } from '../modules/bench-memory';

export const registry = createRegistry();

let envSingleton: HarnessEnv | null = null;
export function getEnv(log: (m: string) => void): HarnessEnv {
  if (!envSingleton) envSingleton = createRnEnv({ appVersion: APP_VERSION, log, memory: createMemoryProbe() });
  return envSingleton;
}

/**
 * If the host driver dropped <benchRoot>/runplan.json, parse it; otherwise null. On Android the bench root is the
 * external files dir when the driver created it (initBenchRoot, C7). A plan whose done marker already exists is not
 * re-run (B13 p): the stale runplan.json is removed instead.
 */
export async function loadPendingRunPlan(env: HarnessEnv): Promise<RunPlan | null> {
  await initBenchRoot();
  const runPlanPath = getRunPlanPath();
  if (!(await env.fs.exists(runPlanPath))) return null;
  const text = await env.fs.readText(runPlanPath);
  const plan = parseRunPlan(text);
  if (await env.fs.exists(`${runPlanPath}.done-${plan.planId}`)) {
    env.log?.(`[runplan] ${plan.planId} already done, ignoring it`);
    await env.fs.unlink(runPlanPath);
    return null;
  }
  return plan;
}

/** Consumes the pending run plan so it is not re-executed on the next launch. */
export async function consumeRunPlan(env: HarnessEnv, plan: RunPlan): Promise<void> {
  const runPlanPath = getRunPlanPath();
  const donePath = `${runPlanPath}.done-${plan.planId}`;
  await env.fs.writeText(donePath, new Date().toISOString());
  await env.fs.unlink(runPlanPath);
}

/**
 * C7 thermal gate: records the OS thermal state (iOS ProcessInfo.thermalState, Android PowerManager thermal status)
 * at plan start and end in <results>/<planId>/thermal.json, which the driver pulls with the results. Binaries built
 * before C7 lack the native function; then nothing is written.
 */
export async function recordThermal(env: HarnessEnv, planId: string, phase: 'start' | 'end'): Promise<void> {
  try {
    const state = getThermalState();
    const dir = env.fs.join(env.resultsDir, planId);
    const path = env.fs.join(dir, 'thermal.json');
    await env.fs.mkdirp(dir);
    const prev = (await env.fs.exists(path)) ? JSON.parse(await env.fs.readText(path)) : { planId };
    prev[phase] = { ...state, ts: new Date().toISOString() };
    await env.fs.writeText(path, JSON.stringify(prev, null, 2));
  } catch (e) {
    env.log?.(`[thermal] unavailable: ${String(e)}`);
  }
}

/**
 * Keep the screen awake while a plan runs (D1 pilot, 2026-11-10: the iPhone auto-locked ~3 min into a plan and iOS
 * suspended the app; on the S23 a locked screen lets Samsung's freezer freeze it). iOS: idle timer off; Android:
 * FLAG_KEEP_SCREEN_ON. Uses the ExpoKeepAwake native module directly: it is linked in every variant (a dependency of
 * `expo`, `ExpoKeepAwake` pod / `expo.modules.keepawake` aar) but `expo-keep-awake` is not a direct dependency of the
 * app, so its JS package is not importable from here. Never throws: no module (headless tests, old binary) = no-op.
 */
const KEEP_AWAKE_TAG = 'bench-runplan';
type KeepAwakeNative = { activate?: (tag: string) => Promise<void>; deactivate?: (tag: string) => Promise<void> };

export async function setKeepAwake(on: boolean, log?: (m: string) => void): Promise<void> {
  try {
    const m = requireOptionalNativeModule<KeepAwakeNative>('ExpoKeepAwake');
    if (!m) {
      log?.('[keep-awake] ExpoKeepAwake native module not available');
      return;
    }
    await (on ? m.activate?.(KEEP_AWAKE_TAG) : m.deactivate?.(KEEP_AWAKE_TAG));
    log?.(`[keep-awake] ${on ? 'on' : 'off'}`);
  } catch (e) {
    log?.(`[keep-awake] ${on ? 'activate' : 'deactivate'} failed: ${String(e)}`);
  }
}

async function withKeepAwake<T>(env: HarnessEnv, fn: () => Promise<T>): Promise<T> {
  await setKeepAwake(true, env.log);
  try {
    return await fn();
  } finally {
    await setKeepAwake(false, env.log);
  }
}

export async function runSmokeAll(env: HarnessEnv, events: RunnerEvents, adapterIds?: string[]): Promise<BenchResult[]> {
  const plan = buildSmokePlan(registry, env.phone.platform, { adapterIds });
  return withKeepAwake(env, () => executePlan(plan, registry, manifest, env, events));
}

export async function runPlan(env: HarnessEnv, plan: RunPlan, events: RunnerEvents): Promise<BenchResult[]> {
  return withKeepAwake(env, () => executePlan(plan, registry, manifest, env, events));
}
