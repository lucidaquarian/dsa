import { defineAlgorithm } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { cleanKeys, generateKeys, keysSchema, M_LIMIT, type KeysInput } from './input';
import { chainStats, markCollisions } from './shared';

const source = `const A = (Math.sqrt(5) - 1) / 2; // 0.618…, Knuth's choice
function hashMultiplication(key: number, m: number): number {
  const frac = (key * A) % 1;
  return Math.floor(m * frac);
}

function build(keys: number[], m: number): number[][] {
  const table: number[][] = Array.from({ length: m }, () => []);
  for (const key of keys) {
    const slot = hashMultiplication(key, m);
    table[slot].push(key);
  }
  return table;
}
`;

export const A = (Math.sqrt(5) - 1) / 2;

export function multiplicationHash(key: number, m: number): number {
  const frac = (key * A) % 1;
  return Math.floor(m * frac);
}

export const hashMultiplication = defineAlgorithm({
  id: 'hash-multiplication',
  name: 'Hash function: multiplication',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(m)' },
  tags: ['hash-function', 'golden-ratio', 'chaining', 'collisions'],
  source: { ts: source },
  // Up to 16, because the generator offers a power of two: that is the case this hash is for.
  inputSchema: keysSchema(8, M_LIMIT),
  generateInput: (seed) => generateKeys(seed, [8, 10, 16][seed % 3]),
  run(input: KeysInput) {
    const { keys, m } = cleanKeys(input, M_LIMIT);
    const t = HashTracer.empty(m, 'chaining');
    t.line(8)
      .say(`An empty table with m = ${m} buckets. m need not be prime here: A does the mixing.`)
      .auxiliary('stats', 'map', chainStats(t));
    for (const key of keys) {
      const product = key * A;
      const frac = product % 1;
      const slot = Math.floor(m * frac);
      t.line(3)
        .say(`${key} × A = ${product.toFixed(4)}; keep the fraction ${frac.toFixed(4)}.`)
        .auxiliary('h', 'map', { key, 'key × A': product.toFixed(4), frac: frac.toFixed(4) });
      t.line(4)
        .say(`⌊${m} × ${frac.toFixed(4)}⌋ = ⌊${(m * frac).toFixed(3)}⌋ = ${slot}.`)
        .pointer('h', slot);
      t.highlightSlot([slot], 'active');
      const before = t.bucket(slot).length;
      t.line(11)
        .say(
          before === 0
            ? `Bucket ${slot} is empty: place ${key}.`
            : `Bucket ${slot} already holds ${t
                .bucket(slot)
                .map((e) => e.key)
                .join(', ')}: a collision. Chain ${key} after it.`,
        )
        .insert(slot, String(key), null);
      t.auxiliary('stats', 'map', chainStats(t));
    }
    t.pointer('h', null);
    t.highlightSlot([], 'active');
    markCollisions(t);
    const stats = chainStats(t);
    t.line(13)
      .say(
        `${keys.length} keys in ${m} buckets: load factor ${stats.load}, ${stats.collisions} collision${stats.collisions === 1 ? '' : 's'}, longest chain ${stats.longest}. Consecutive keys land far apart because each step adds 0.618 of a turn.`,
      )
      .auxiliary('stats', 'map', stats);
    return t.finish();
  },
});
