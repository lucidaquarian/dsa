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

  it('division names what a prime m cannot separate, which is a residue class', () => {
    // The verdict said a prime m means "keys sharing a factor with m still spread out", which is
    // backwards: the only keys sharing a factor with a prime m are its multiples, and those all
    // land in bucket 0. The first rewrite said "only multiples of m land together", which is also
    // wrong — division hashing collides on a residue class, and 5, 16 and 27 are not multiples of
    // anything. Both cases are asserted here, because the sentence has to cover both.
    const verdict = (keys: number[], m: number): string => {
      const trace = hashDivision.run({ keys, m });
      return trace.events[trace.events.length - 1]?.message ?? '';
    };

    const multiples = hashDivision.run({ keys: [11, 22, 33, 5, 7], m: 11 });
    expect(last(multiples).buckets[0]?.map((e) => e.key)).toEqual(['11', '22', '33']);
    expect(verdict([11, 22, 33, 5, 7], 11)).toContain('longest chain 3');

    // Three keys, none a multiple of 11, all of them 5 mod 11: the same collapse, away from 0.
    const residue = hashDivision.run({ keys: [5, 16, 27], m: 11 });
    expect(last(residue).buckets[5]?.map((e) => e.key)).toEqual(['5', '16', '27']);

    for (const text of [verdict([11, 22, 33, 5, 7], 11), verdict([5, 16, 27], 11)]) {
      expect(text).toContain('differ by a multiple of 11');
      expect(text).not.toMatch(/sharing a factor with m still spread/);
      expect(text).not.toMatch(/Only multiples of 11 land together/);
    }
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
