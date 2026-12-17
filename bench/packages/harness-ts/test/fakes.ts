import type { FileSystemPort, HarnessEnv, ModelManifest, PhoneInfo } from '../src/types';
import { createHash } from 'node:crypto';

/** In-memory file system with a fake network: url -> bytes. */
export class MemFs implements FileSystemPort {
  files = new Map<string, string>();
  bytes = new Map<string, Uint8Array>();
  dirs = new Set<string>();
  network = new Map<string, string>();
  downloads = 0;

  join(...parts: string[]) { return parts.join('/').replace(/\/+/g, '/'); }
  async exists(p: string) { return this.files.has(p) || this.dirs.has(p); }
  async stat(p: string) { const f = this.files.get(p); return f == null ? null : { bytes: Buffer.byteLength(f) }; }
  async mkdirp(p: string) { this.dirs.add(p); }
  async writeText(p: string, t: string) { this.files.set(p, t); }
  async readText(p: string) { const f = this.files.get(p); if (f == null) throw new Error(`ENOENT ${p}`); return f; }
  async unlink(p: string) { this.files.delete(p); this.bytes.delete(p); }
  async writeBytes(p: string, d: Uint8Array) { this.bytes.set(p, d); }
  async sha256(p: string) { return createHash('sha256').update(await this.readText(p)).digest('hex'); }
  async download(url: string, p: string, onProgress?: (w: number, t: number) => void) {
    const body = this.network.get(url);
    if (body == null) throw new Error(`fake network: 404 ${url}`);
    this.downloads++;
    onProgress?.(Buffer.byteLength(body), Buffer.byteLength(body));
    this.files.set(p, body);
  }
}

export const fakePhone: PhoneInfo = { platform: 'ios', model: 'iPhone 17', os: 'iOS', osVersion: '26.5', isSimulator: false };

export function fakeEnv(fs: MemFs, memory = false): HarnessEnv {
  let t = 0;
  return {
    phone: fakePhone,
    fs,
    now: () => (t += 1.5),
    modelsDir: '/models',
    resultsDir: '/results',
    appVersion: 'test',
    ...(memory ? { memory: { metric: 'phys_footprint' as const, sample: async () => 100 } } : {}),
  };
}

export function fakeManifest(fs: MemFs): ModelManifest {
  const body = 'tiny model payload';
  const url = 'https://example.invalid/dummy.bin';
  fs.network.set(url, body);
  return {
    schemaVersion: '1.0.0',
    models: {
      'dummy-echo': {
        name: 'Dummy echo',
        tool: 'dummy',
        family: 'llm',
        quant: null,
        files: [{ name: 'dummy.bin', role: 'model', url, sha256: createHash('sha256').update(body).digest('hex'), bytes: Buffer.byteLength(body) }],
      },
    },
  };
}
