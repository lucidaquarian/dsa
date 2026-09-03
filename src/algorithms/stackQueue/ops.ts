import { createRng } from '@/engine/random';

export interface Op {
  name: string;
  value?: number;
}

/**
 * Parses "push 3, pop, peek" style operation lists. Names are matched
 * case-insensitively against `allowed`; those in `withValue` need an integer.
 */
export function parseOps(
  text: string,
  allowed: readonly string[],
  withValue: readonly string[],
): Op[] {
  const ops: Op[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const token = raw.trim();
    if (!token) continue;
    const [nameRaw, ...rest] = token.split(/\s+/);
    const name = (nameRaw ?? '').toLowerCase();
    if (!allowed.includes(name)) {
      throw new Error(`Unknown operation "${token}". Use: ${allowed.join(', ')}.`);
    }
    if (withValue.includes(name)) {
      const value = Number(rest[0]);
      if (rest.length !== 1 || !Number.isInteger(value)) {
        throw new Error(`"${token}" needs exactly one integer, for example "${name} 7".`);
      }
      ops.push({ name, value });
    } else {
      if (rest.length > 0) throw new Error(`"${name}" takes no value.`);
      ops.push({ name });
    }
  }
  if (ops.length === 0) throw new Error('Enter at least one operation.');
  return ops;
}

export function formatOps(ops: readonly Op[]): string {
  return ops.map((o) => (o.value === undefined ? o.name : `${o.name} ${o.value}`)).join(', ');
}

/** Seeded operation list: `adders` are weighted so the structure grows before it shrinks. */
export function generateOps(
  seed: number,
  adders: readonly string[],
  removers: readonly string[],
  count = 8,
): Op[] {
  const rng = createRng(seed);
  const ops: Op[] = [];
  let size = 0;
  for (let i = 0; i < count; i++) {
    const add = size === 0 || rng.next() < 0.6;
    if (add) {
      ops.push({ name: adders[rng.int(0, adders.length - 1)] ?? 'push', value: rng.int(1, 99) });
      size++;
    } else {
      ops.push({ name: removers[rng.int(0, removers.length - 1)] ?? 'pop' });
      if (!ops[ops.length - 1]?.name.startsWith('peek')) size = Math.max(0, size - 1);
    }
  }
  return ops;
}
