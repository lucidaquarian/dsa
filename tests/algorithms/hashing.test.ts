import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { hashDivision } from '@/algorithms/hashing/division';
import { hashingAlgorithms } from '@/algorithms/hashing';
import { generateKeys, parseWords } from '@/algorithms/hashing/input';
import { hashMultiplication, multiplicationHash } from '@/algorithms/hashing/multiplication';
import { hashPolynomial, P, polyHash } from '@/algorithms/hashing/polynomial';
import type { AlgorithmMeta } from '@/engine/registry';
import type { HashSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'hash'>): HashSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const keysInput = fc
  .tuple(
    fc.uniqueArray(fc.integer({ min: 0, max: 99 }), { minLength: 1, maxLength: 16 }),
    fc.integer({ min: 2, max: 13 }),
  )
  .map(([keys, m]) => ({ keys, m }));

function expectTable(s: HashSnapshot, keys: string[], slotOf: (k: string) => number) {
  expect(s.capacity).toBeGreaterThan(0);
  expect(s.size).toBe(keys.length);
  for (const k of keys) {
    const slot = slotOf(k);
    expect(s.buckets[slot]?.some((e) => e.key === k)).toBe(true);
  }
  const crowded = s.buckets.flatMap((b, i) => (b.length > 1 ? [i] : []));
  expect(s.highlights.find((h) => h.style === 'error')?.slots ?? []).toEqual(crowded);
  expect(s.highlights.find((h) => h.style === 'active')?.slots ?? []).toEqual([]);
  expect(s.pointers).toEqual({});
}

describe('Hash functions', () => {
  it('division places every key at key mod m and marks crowded buckets', () => {
    fc.assert(
      fc.property(keysInput, (input) => {
        const s = last(hashDivision.run(input));
        expect(s.capacity).toBe(input.m);
        expectTable(s, input.keys.map(String), (k) => Number(k) % input.m);
      }),
      { numRuns: 100 },
    );
    const trace = hashDivision.run({ keys: [7, 14, 21, 3], m: 7 });
    expect(trace.events[trace.events.length - 1]?.message).toContain('prime');
    expect(last(trace).buckets[0]?.map((e) => e.key)).toEqual(['7', '14', '21']);
  });

  it('multiplication places every key at floor(m · frac(key · A))', () => {
    fc.assert(
      fc.property(keysInput, (input) => {
        const s = last(hashMultiplication.run(input));
        expectTable(s, input.keys.map(String), (k) => multiplicationHash(Number(k), input.m));
        for (const k of input.keys) {
          const h = multiplicationHash(k, input.m);
          expect(h).toBeGreaterThanOrEqual(0);
          expect(h).toBeLessThan(input.m);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('polynomial hashes words with Horner’s rule and parses the word list', () => {
    expect(parseWords('a, b ,, c a  d')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseWords('')).toEqual([]);
    expect(parseWords(Array.from({ length: 30 }, (_, i) => `w${i}`).join(' '))).toHaveLength(16);
    expect(polyHash('ab', P, 1000)).toBe((97 * 31 + 98) % 1000);
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 10 }),
        fc.integer({ min: 2, max: 13 }),
        (list, m) => {
          const s = last(hashPolynomial.run({ words: list.join(', '), m }));
          expectTable(s, list, (w) => polyHash(w, P, m));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('cleans inputs: duplicate keys and out-of-range m', () => {
    const s = last(hashDivision.run({ keys: [5, 5, 12], m: 99 }));
    expect(s.capacity).toBe(13);
    expect(s.size).toBe(2);
  });
});

describe('registry, lines, and determinism', () => {
  it('lists the hashing category with executable line references and deterministic traces', () => {
    const group = registry.byCategory().find((g) => g.category === 'hashing');
    expect(group?.algorithms.map((a) => a.id)).toEqual(hashingAlgorithms.map((a) => a.id));
    for (const meta of hashingAlgorithms as AlgorithmMeta[]) {
      for (let seed = 1; seed <= 8; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        expect(meta.run(input)).toEqual(trace);
      }
    }
    expect(new Set(generateKeys(3).keys).size).toBe(generateKeys(3).keys.length);
    expectValidLineReferences(hashPolynomial, hashPolynomial.run({ words: '', m: 5 }));
  });
});
