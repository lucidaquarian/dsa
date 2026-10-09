import { defineAlgorithm } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { cleanKeys, generateKeys, keysSchema, type KeysInput } from './input';
import { chainStats, markCollisions } from './shared';

const source = `function hashDivision(key: number, m: number): number {
  return key % m;
}

function build(keys: number[], m: number): number[][] {
  const table: number[][] = Array.from({ length: m }, () => []);
  for (const key of keys) {
    const slot = hashDivision(key, m);
    table[slot].push(key);
  }
  return table;
}
`;

export const hashDivision = defineAlgorithm({
  id: 'hash-division',
  name: 'Hash function: division',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(m)' },
  tags: ['hash-function', 'modulo', 'chaining', 'collisions'],
  source: { ts: source },
  inputSchema: keysSchema(7),
  generateInput: (seed) => generateKeys(seed),
  run(input: KeysInput) {
    const { keys, m } = cleanKeys(input);
    const t = HashTracer.empty(m, 'chaining');
    t.line(6).say(`An empty table with m = ${m} buckets.`).auxiliary('stats', 'map', chainStats(t));
    for (const key of keys) {
      const slot = key % m;
      t.line(8).say(`h(${key}) = ${key} mod ${m} = ${slot}.`).pointer('h', slot);
      t.highlightSlot([slot], 'active');
      const before = t.bucket(slot).length;
      t.line(9)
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
    t.line(11)
      .say(
        `${keys.length} keys in ${m} buckets: load factor ${stats.load}, ${stats.collisions} collision${stats.collisions === 1 ? '' : 's'}, longest chain ${stats.longest}. ` +
          (isPrime(m)
            ? `${m} is prime, so it shares no factor with any stride smaller than itself: step through keys by a fixed amount and the buckets cycle through all ${m} before one repeats. What no m can separate is keys that differ by a multiple of ${m} — ${m}, ${2 * m} and ${3 * m} together in bucket 0 is only the run of those that starts at 0.`
            : `${m} is not prime: keys that share a factor with ${m} pile into the same buckets. A prime m spreads them better.`),
      )
      .auxiliary('stats', 'map', stats);
    return t.finish();
  },
});

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}
