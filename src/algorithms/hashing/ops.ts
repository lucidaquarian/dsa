import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export type HashOpName = 'insert' | 'search' | 'delete';
export interface HashOp {
  name: HashOpName;
  key: number;
}

export interface TableInput {
  m: number;
  ops: string;
}

export const MAX_OPS = 24;

/** Parses "insert 12, search 12; delete 12" (commas, semicolons, or newlines) into operations. */
export function parseHashOps(text: string): HashOp[] {
  const ops: HashOp[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const part = raw.trim();
    if (part.length === 0) continue;
    const tokens = part.split(/\s+/);
    const [name, key, ...rest] = tokens;
    if (name !== 'insert' && name !== 'search' && name !== 'delete') {
      throw new Error(`Unknown operation "${name ?? ''}"; use insert, search, or delete`);
    }
    if (key === undefined || rest.length > 0 || !/^\d+$/.test(key)) {
      throw new Error(`"${part}" should be "${name} <key>" with a whole number key`);
    }
    const k = Number(key);
    if (k > 999) throw new Error(`Key ${k} is too large; keys go up to 999`);
    ops.push({ name, key: k });
    if (ops.length > MAX_OPS) throw new Error(`At most ${MAX_OPS} operations`);
  }
  return ops;
}

export function tableSchema(defaultM: number, defaultOps: string): InputSchema {
  return {
    fields: [
      { kind: 'int', key: 'm', label: 'Initial size m', range: [3, 13], default: defaultM },
      {
        kind: 'string',
        key: 'ops',
        label: `Operations (insert, search, delete; up to ${MAX_OPS})`,
        maxLength: 260,
        default: defaultOps,
      },
    ],
  };
}

/** Seeded mix of inserts, then searches and deletes on present and absent keys. */
export function generateTableInput(seed: number, mChoices: number[]): TableInput {
  const rng = createRng(seed);
  const m = mChoices[rng.int(0, mChoices.length - 1)] ?? 7;
  const keys = rng.shuffle(Array.from({ length: 90 }, (_, i) => i + 10)).slice(0, rng.int(6, 9));
  const ops: string[] = keys.map((k) => `insert ${k}`);
  const present = [...keys];
  for (let k = 0; k < 5; k++) {
    const roll = rng.next();
    if (roll < 0.35 && present.length > 0) {
      const idx = rng.int(0, present.length - 1);
      ops.push(`delete ${present[idx] ?? 0}`);
      present.splice(idx, 1);
    } else if (roll < 0.7) {
      ops.push(`search ${present[rng.int(0, Math.max(0, present.length - 1))] ?? keys[0] ?? 10}`);
    } else if (roll < 0.85) {
      ops.push(`search ${rng.int(100, 199)}`);
    } else {
      const k = rng.int(10, 99);
      ops.push(`insert ${k}`);
      if (!present.includes(k)) present.push(k);
    }
  }
  return { m, ops: ops.join(', ') };
}

export const clampM = (m: number): number => Math.max(3, Math.min(13, Math.floor(m)));
