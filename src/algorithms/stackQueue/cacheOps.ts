import type { InputSchema } from '@/engine/registry';

export interface CacheOp {
  name: 'get' | 'put';
  key: number;
  /** Present for `put` only. */
  value?: number;
}

export interface CacheInput {
  capacity: number;
  ops: string;
}

export const MAX_CACHE_OPS = 18;

/** Parses "put 1 10, get 1, put 2 20" (commas, semicolons, or newlines) into operations. */
export function parseCacheOps(text: string): CacheOp[] {
  const ops: CacheOp[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const part = raw.trim();
    if (part.length === 0) continue;
    const [name, key, value, ...rest] = part.split(/\s+/);
    if (name !== 'get' && name !== 'put') {
      throw new Error(`Unknown operation "${name ?? ''}"; use get or put.`);
    }
    if (key === undefined || !/^\d{1,3}$/.test(key)) {
      throw new Error(`"${part}" needs a whole key from 0 to 999, for example "${name} 3".`);
    }
    if (name === 'get') {
      if (value !== undefined) throw new Error(`"${part}" — get takes a key and nothing else.`);
      ops.push({ name, key: Number(key) });
    } else {
      if (value === undefined || rest.length > 0 || !/^\d{1,3}$/.test(value)) {
        throw new Error(`"${part}" needs a key and a value, for example "put 3 30".`);
      }
      ops.push({ name, key: Number(key), value: Number(value) });
    }
    if (ops.length > MAX_CACHE_OPS) throw new Error(`At most ${MAX_CACHE_OPS} operations.`);
  }
  if (ops.length === 0) throw new Error('Enter at least one operation.');
  return ops;
}

export function formatCacheOps(ops: readonly CacheOp[]): string {
  return ops
    .map((o) => (o.name === 'get' ? `get ${o.key}` : `put ${o.key} ${o.value ?? 0}`))
    .join(', ');
}

export function cacheSchema(defaultCapacity: number, defaultOps: string): InputSchema {
  return {
    fields: [
      { kind: 'int', key: 'capacity', label: 'Capacity', range: [2, 5], default: defaultCapacity },
      {
        kind: 'string',
        key: 'ops',
        label: `Operations (get, put; up to ${MAX_CACHE_OPS})`,
        maxLength: 200,
        default: defaultOps,
      },
    ],
  };
}

export const clampCapacity = (c: number): number => Math.max(2, Math.min(5, Math.floor(c)));
