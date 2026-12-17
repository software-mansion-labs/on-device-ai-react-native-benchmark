import type { BenchAdapter, Family } from './types';

export class AdapterRegistry {
  private readonly adapters = new Map<string, BenchAdapter<any, any>>();

  register(adapter: BenchAdapter<any, any>): this {
    if (this.adapters.has(adapter.id)) throw new Error(`adapter ${adapter.id} registered twice`);
    this.adapters.set(adapter.id, adapter);
    return this;
  }

  get(id: string): BenchAdapter<any, any> {
    const a = this.adapters.get(id);
    if (!a) throw new Error(`adapter "${id}" not registered (known: ${[...this.adapters.keys()].join(', ')})`);
    return a;
  }

  has(id: string): boolean {
    return this.adapters.has(id);
  }

  list(platform?: 'ios' | 'android'): BenchAdapter<any, any>[] {
    const all = [...this.adapters.values()];
    return platform ? all.filter((a) => !a.platforms || a.platforms.includes(platform)) : all;
  }

  byFamily(family: Family): BenchAdapter<any, any>[] {
    return this.list().filter((a) => a.family === family);
  }
}
