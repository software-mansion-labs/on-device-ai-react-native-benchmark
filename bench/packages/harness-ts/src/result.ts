import type { BenchAdapter, BenchResult, HarnessEnv, Mode, ModelRef } from './types';
import { HARNESS_VERSION, SCHEMA_VERSION } from './types';

/**
 * <planId>__<adapterId>__<modelId>[.<backend>]__<inputId>__r<repeat> (unsafe characters -> `_`).
 * The model id (and the requested backend, when the step sets one) is part of the id so that two steps of one adapter
 * with different models or backends in one plan do not overwrite each other's result file (B5 h). Result files written
 * before C7 have no model segment.
 */
export function makeRunId(
  planId: string,
  adapterId: string,
  modelId: string,
  inputId: string,
  repeatIndex: number,
  backend?: string,
): string {
  const safe = (s: string) => s.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const model = backend ? `${modelId}.${backend}` : modelId;
  return `${safe(planId)}__${safe(adapterId)}__${safe(model)}__${safe(inputId)}__r${repeatIndex}`;
}

export function modelSummary(model: ModelRef): BenchResult['model'] {
  const files = model.manifest.files;
  return {
    id: model.id,
    name: model.manifest.name,
    file: files[0]?.name ?? '',
    sha256: files[0]?.sha256 ?? 'unverified',
    bytes: files.reduce((a, f) => a + (f.bytes ?? 0), 0),
    quant: model.manifest.quant ?? null,
    files: files.map((f) => ({ name: f.name, sha256: f.sha256, bytes: f.bytes })),
  };
}

export function baseResult(
  env: HarnessEnv,
  planId: string,
  mode: Mode,
  adapter: BenchAdapter,
  model: ModelRef,
  inputId: string,
  repeat: { index: number; warmup: boolean; block?: number } | undefined,
  backend?: string,
): BenchResult {
  return {
    schemaVersion: SCHEMA_VERSION,
    runId: makeRunId(planId, adapter.id, model.id, inputId, repeat?.index ?? 0, backend),
    planId,
    adapterId: adapter.id,
    tool: adapter.tool,
    toolVersion: adapter.toolVersion,
    variant: adapter.variant,
    family: adapter.family,
    model: modelSummary(model),
    phone: env.phone,
    backend: { kind: 'unknown', evidence: 'unknown' },
    mode,
    ...(mode === 'measure' && repeat ? { repeat } : {}),
    input: { id: inputId },
    timing: { e2eMs: 0, clock: 'performance.now' },
    sanity: 'skipped',
    harnessVersion: HARNESS_VERSION,
    ...(env.appVersion ? { appVersion: env.appVersion } : {}),
    ts: new Date().toISOString(),
  };
}

export function errorInfo(e: unknown, phase: NonNullable<BenchResult['error']>['phase']): NonNullable<BenchResult['error']> {
  if (e instanceof Error) return { message: e.message, name: e.name, stack: e.stack, phase };
  return { message: String(e), phase };
}

/** Writes <resultsDir>/<planId>/<runId>.json */
export async function writeResult(env: HarnessEnv, result: BenchResult): Promise<string> {
  const dir = env.fs.join(env.resultsDir, result.planId);
  await env.fs.mkdirp(dir);
  const path = env.fs.join(dir, `${result.runId}.json`);
  await env.fs.writeText(path, JSON.stringify(result, null, 2));
  return path;
}
