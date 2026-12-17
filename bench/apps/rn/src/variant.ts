import Constants from 'expo-constants';

export type BenchVariant = 'main' | 'onnx' | 'native' | 'ra';
export const BENCH_VARIANT: BenchVariant = (Constants.expoConfig?.extra?.benchVariant as BenchVariant) ?? 'main';
export const APP_VERSION = `${Constants.expoConfig?.version ?? '0.0.0'}+${BENCH_VARIANT}`;
/** B6: packages of this variant left out of this binary (BENCH_EXCLUDE at build time, see app.config.ts). */
export const BENCH_EXCLUDED: string[] = (Constants.expoConfig?.extra?.benchExcluded as string[] | undefined) ?? [];
