import { describe, expect, it } from 'vitest';
import { createRng } from '@/engine/random';

describe('createRng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(Array.from({ length: 5 }, () => createRng(43).next()));
  });

  it('int() stays within the inclusive range and hits both ends', () => {
    const rng = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = rng.int(1, 3);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(3);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
    expect(() => rng.int(3, 1)).toThrow(RangeError);
  });

  it('shuffle() is a permutation and does not mutate the input', () => {
    const rng = createRng(1);
    const input = [1, 2, 3, 4, 5, 6];
    const out = rng.shuffle(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
  });
});
