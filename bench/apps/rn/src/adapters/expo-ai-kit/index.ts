// B7: loaded only in the `native` variant (adapters/index.ts requires this file lazily); expo-ai-kit's native module
// exists only where the package is autolinked.
export { AikitLlmAdapter } from './llm';
export { AikitStructuredAdapter } from './structured';
export { AikitSttAdapter } from './stt';
export { AikitEmbedAdapter } from './embed';
export { AikitOcrAdapter, AikitLabelsAdapter, AikitFacesAdapter } from './vision';
export { AikitToolsAdapter } from './tools';
