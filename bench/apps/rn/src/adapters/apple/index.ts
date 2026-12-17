// B1: loaded only on iOS (adapters/index.ts requires this file lazily). The package calls
// TurboModuleRegistry.getEnforcing at import time and has no Android module, so importing it there throws.
export { AppleLlmAdapter } from './llm';
export { AppleStructuredAdapter } from './structured';
export { AppleSttAdapter } from './stt';
export { AppleTtsAdapter } from './tts';
export { AppleEmbedAdapter } from './embed';
export { AppleToolsAdapter } from './tools';
