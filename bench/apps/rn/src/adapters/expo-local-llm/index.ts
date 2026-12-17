// B8: loaded only in the `main` variant (adapters/index.ts requires this file lazily); expo-local-llm's native module
// exists only where the package is autolinked. Both platforms: Apple FM on iOS, Gemini Nano (ML Kit) on Android.
export { LocalLlmLlmAdapter } from './llm';
export { LocalLlmStructuredAdapter } from './structured';
export { LocalLlmToolsAdapter } from './tools';
