import type { PlanStep, RunPlan } from './types';
import { SCHEMA_VERSION } from './types';

/**
 * Light structural validation usable on device (no ajv: Hermes has no `new Function`).
 * Full JSON-schema validation happens on the host with @bench/schema.
 */
export function parseRunPlan(json: string | unknown): RunPlan {
  const plan = (typeof json === 'string' ? JSON.parse(json) : json) as Partial<RunPlan>;
  if (!plan || typeof plan !== 'object') throw new Error('run plan: not an object');
  if (plan.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`run plan: schemaVersion ${String(plan.schemaVersion)} != ${SCHEMA_VERSION}`);
  }
  if (!plan.planId) throw new Error('run plan: planId missing');
  if (plan.mode !== 'smoke' && plan.mode !== 'measure') throw new Error('run plan: mode must be smoke|measure');
  if (!Array.isArray(plan.steps) || plan.steps.length === 0) throw new Error('run plan: steps empty');
  plan.steps.forEach((s, i) => {
    if (!s.adapterId) throw new Error(`run plan: steps[${i}].adapterId missing`);
    if (!s.modelId) throw new Error(`run plan: steps[${i}].modelId missing`);
    if (!Array.isArray(s.inputs) || s.inputs.length === 0) throw new Error(`run plan: steps[${i}].inputs empty`);
    s.inputs.forEach((inp, j) => {
      if (!inp.id) throw new Error(`run plan: steps[${i}].inputs[${j}].id missing`);
    });
  });
  return plan as RunPlan;
}

export interface ResolvedSettings {
  warmups: number;
  repeats: number;
  interleave: boolean;
  measureMemory: boolean;
  coldLoad: boolean;
  stopOnError: boolean;
  cooldownMs: number;
  /** undefined = runner default (depends on the probe metric). */
  memorySampleMs?: number;
  disposeSettleMs?: number;
}

export function resolveSettings(plan: RunPlan): ResolvedSettings {
  const s = plan.settings ?? {};
  if (plan.mode === 'smoke') {
    // Smoke mode ignores repeat settings by definition (the result schema): one run per input.
    return {
      warmups: 0,
      repeats: 1,
      interleave: false,
      measureMemory: s.measureMemory ?? false,
      coldLoad: false,
      stopOnError: s.stopOnError ?? false,
      cooldownMs: s.cooldownMs ?? 0,
      memorySampleMs: s.memorySampleMs,
      disposeSettleMs: s.disposeSettleMs,
    };
  }
  return {
    warmups: s.warmups ?? 3,
    repeats: s.repeats ?? 20,
    interleave: s.interleave ?? true,
    measureMemory: s.measureMemory ?? true,
    coldLoad: s.coldLoad ?? false,
    stopOnError: s.stopOnError ?? false,
    cooldownMs: s.cooldownMs ?? 0,
    memorySampleMs: s.memorySampleMs,
    disposeSettleMs: s.disposeSettleMs,
  };
}

/** Flattens a plan into an ordered list of (step, input, repeat) work items honouring interleaving. */
export interface WorkItem {
  stepIndex: number;
  step: PlanStep;
  inputIndex: number;
  repeatIndex: number; // 0..warmups-1 are warmups
  warmup: boolean;
  block: number;
}

export function expandPlan(plan: RunPlan): WorkItem[] {
  const s = resolveSettings(plan);
  const total = s.warmups + s.repeats;
  const items: WorkItem[] = [];
  const perStep = (stepIndex: number, repeatIndex: number, block: number) => {
    const step = plan.steps[stepIndex];
    step.inputs.forEach((_, inputIndex) => {
      items.push({ stepIndex, step, inputIndex, repeatIndex, warmup: repeatIndex < s.warmups, block });
    });
  };
  if (s.interleave) {
    // Block r runs every step once: A,B,C,A,B,C ... (each step keeps its model loaded between blocks
    // only if the runner decides so; the runner reloads when the adapter changes).
    for (let r = 0; r < total; r++) {
      for (let st = 0; st < plan.steps.length; st++) perStep(st, r, r);
    }
  } else {
    for (let st = 0; st < plan.steps.length; st++) {
      for (let r = 0; r < total; r++) perStep(st, r, 0);
    }
  }
  return items;
}
