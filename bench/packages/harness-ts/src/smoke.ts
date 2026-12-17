import type { AdapterRegistry } from './registry';
import type { RunPlan } from './types';
import { SCHEMA_VERSION } from './types';

/** One run per adapter with its smokeInput; the same plan shape the host driver would send. */
export function buildSmokePlan(
  registry: AdapterRegistry,
  platform: 'ios' | 'android',
  opts: { planId?: string; adapterIds?: string[] } = {},
): RunPlan {
  const adapters = registry.list(platform).filter((a) => !opts.adapterIds || opts.adapterIds.includes(a.id));
  return {
    schemaVersion: SCHEMA_VERSION,
    planId: opts.planId ?? `smoke-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`,
    mode: 'smoke',
    description: 'Auto-generated: one smoke input per adapter',
    createdAt: new Date().toISOString(),
    steps: adapters.map((a) => ({
      adapterId: a.id,
      modelId: a.defaultModelId,
      inputs: [{ id: a.smokeInput.id, payload: { smoke: true } }],
    })),
  };
}
