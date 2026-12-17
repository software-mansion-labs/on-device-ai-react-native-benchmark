// B11: loaded only in the `main` variant (adapters/index.ts requires this file lazily). expo-ai uses
// `requireOptionalNativeModule`, so importing it without the native module is safe (availability = module-unavailable).
export { ExpoAiLlmAdapter } from './llm';
export { ExpoAiStructuredAdapter } from './structured';
export { ExpoAiToolsAdapter } from './tools';
