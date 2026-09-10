import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generateGraph } from '@/algorithms/graphs/generate';
import {
  decodeInput,
  decodeShare,
  encodeInput,
  encodeShare,
  MAX_INPUT_CHARS,
  sameJson,
} from '@/engine/share';

describe('share encoding', () => {
  it('round-trips seed, step, and JSON inputs including graph specs and unicode strings', () => {
    fc.assert(
      fc.property(
        // From zero: it is an ordinary seed, and excluding it here is how a bug that dropped
        // `?seed=0` on decode went unnoticed.
        fc.integer({ min: 0, max: 999999 }),
        fc.integer({ min: 0, max: 5000 }),
        fc.oneof(
          fc.record({ values: fc.array(fc.integer({ min: -99, max: 99 }), { maxLength: 60 }) }),
          fc.record({ a: fc.string(), b: fc.string() }),
          fc.constant({ graph: generateGraph('connected', 3, 8, { weighted: true }) }),
        ),
        (seed, step, input) => {
          const query = encodeShare({ seed, step, input });
          const back = decodeShare(query);
          expect(back.seed).toBe(seed);
          expect(back.step).toBe(step > 0 ? step : undefined);
          expect(back.input).toEqual(input);
          expect(new URLSearchParams(query).get('input') ?? '').not.toMatch(/[+/=]/);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('omits the input when it is too large and ignores malformed parameters', () => {
    const huge = { values: Array.from({ length: 5000 }, (_, i) => i) };
    expect(encodeInput(huge)).toBeNull();
    expect(encodeShare({ seed: 3, input: huge })).toBe('seed=3');
    expect(encodeShare({})).toBe('');
    expect(decodeShare('step=-1&input=%%%')).toEqual({});
    // Zero is a real seed, not a malformed one: dropping it sent the page to a random seed.
    expect(decodeShare('seed=0')).toEqual({ seed: 0 });
    expect(encodeShare({ seed: 0 })).toBe('seed=0');
    expect(decodeShare('seed=abc&step=3.5')).toEqual({});
    expect(decodeShare('seed=12345678901')).toEqual({});
    // Any unsigned 32-bit value can come out of randomSeed(), so ten digits must round-trip.
    expect(decodeShare('seed=4294967295')).toEqual({ seed: 4294967295 });
    expect(decodeShare('seed=4294967296')).toEqual({});
    expect(decodeInput('bm90IGpzb24')).toBeUndefined();
    expect(decodeInput(encodeInput(42) ?? '')).toBeUndefined();
    expect(decodeInput(encodeInput('str') ?? '')).toBeUndefined();
    expect(encodeInput(undefined)).toBeNull();
    expect(MAX_INPUT_CHARS).toBeGreaterThan(1000);
    expect(sameJson({ a: [1, 2] }, { a: [1, 2] })).toBe(true);
    expect(sameJson({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
  });
});
