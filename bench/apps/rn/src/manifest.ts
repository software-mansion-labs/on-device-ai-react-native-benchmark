import type { ModelManifest } from '@bench/harness-ts';
// Metro watches the workspace root (metro.config.js), so the shared manifest is bundled from source.
import manifestJson from '../../../data/models/manifest.json';

export const manifest = manifestJson as unknown as ModelManifest;
