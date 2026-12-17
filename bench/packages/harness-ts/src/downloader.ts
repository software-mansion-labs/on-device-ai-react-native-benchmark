import type { FileSystemPort, ManifestModel, ModelManifest, ModelRef } from './types';

export interface DownloadProgress {
  modelId: string;
  file: string;
  written: number;
  total: number;
}

/**
 * Manifest-driven downloader. Every file is verified by SHA-256 after download; a file whose
 * manifest hash is "unverified" is accepted and its computed hash is reported so the manifest
 * can be filled in (tools/models/hash.py does the same on the host).
 */
export class ModelDownloader {
  constructor(
    private readonly fs: FileSystemPort,
    private readonly modelsDir: string,
    private readonly log: (m: string) => void = () => {},
  ) {}

  dirFor(modelId: string): string {
    return this.fs.join(this.modelsDir, modelId.replace(/[^a-zA-Z0-9._-]+/g, '_'));
  }

  async isReady(modelId: string, model: ManifestModel): Promise<boolean> {
    const dir = this.dirFor(modelId);
    for (const f of model.files) {
      const st = await this.fs.stat(this.fs.join(dir, f.name));
      if (!st) return false;
      if (f.bytes > 0 && st.bytes !== f.bytes) return false;
    }
    return true;
  }

  /**
   * Ensures all files exist locally with the right size and hash. Returns the ModelRef.
   * Hash check happens only right after a download (hashing multi-GB files on every launch is too slow);
   * size is checked every time.
   */
  async ensure(
    modelId: string,
    model: ManifestModel,
    onProgress?: (p: DownloadProgress) => void,
  ): Promise<ModelRef & { computedHashes: Record<string, string> }> {
    const dir = this.dirFor(modelId);
    await this.fs.mkdirp(dir);
    const localPaths: string[] = [];
    const computedHashes: Record<string, string> = {};
    for (const f of model.files) {
      const path = this.fs.join(dir, f.name);
      const st = await this.fs.stat(path);
      const sizeOk = st && (f.bytes === 0 || st.bytes === f.bytes);
      if (!sizeOk) {
        if (st) {
          this.log(`[download] ${f.name}: size ${st.bytes} != ${f.bytes}, re-downloading`);
          await this.fs.unlink(path);
        }
        this.log(`[download] ${modelId}/${f.name} <- ${f.url}`);
        await this.fs.download(f.url, path, (written, total) =>
          onProgress?.({ modelId, file: f.name, written, total }),
        );
        const hash = await this.fs.sha256(path);
        computedHashes[f.name] = hash;
        if (f.sha256 !== 'unverified' && hash !== f.sha256) {
          await this.fs.unlink(path);
          throw new Error(`sha256 mismatch for ${modelId}/${f.name}: got ${hash}, manifest ${f.sha256}`);
        }
        if (f.sha256 === 'unverified') {
          this.log(`[download] ${modelId}/${f.name} sha256=${hash} (manifest says unverified; fill it in)`);
        }
      }
      localPaths.push(path);
    }
    return makeModelRef(modelId, model, localPaths, computedHashes);
  }

  async remove(modelId: string, model: ManifestModel): Promise<void> {
    const dir = this.dirFor(modelId);
    for (const f of model.files) {
      const p = this.fs.join(dir, f.name);
      if (await this.fs.exists(p)) await this.fs.unlink(p);
    }
  }
}

export function makeModelRef(
  id: string,
  manifest: ManifestModel,
  localPaths: string[],
  computedHashes: Record<string, string> = {},
): ModelRef & { computedHashes: Record<string, string> } {
  return {
    id,
    manifest,
    localPaths,
    primaryPath: localPaths[0],
    computedHashes,
    path(roleOrName: string) {
      const idx = manifest.files.findIndex((f) => f.role === roleOrName || f.name === roleOrName);
      return idx >= 0 ? localPaths[idx] : undefined;
    },
  };
}

export function getManifestModel(manifest: ModelManifest, modelId: string): ManifestModel {
  const m = manifest.models[modelId];
  if (!m) throw new Error(`model "${modelId}" not in manifest (${Object.keys(manifest.models).length} models known)`);
  return m;
}
