import { describe, expect, it } from 'vitest';
import { kadane } from '@/algorithms/arrays/kadane';
import { slidingWindow } from '@/algorithms/arrays/slidingWindow';
import { twoPointers } from '@/algorithms/arrays/twoPointers';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const result = (trace: Trace<'array'>): Record<string, unknown> => {
  const state = last(trace).auxiliary.result?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** Every pair, which is what two pointers exists to avoid. */
function refPair(values: number[], target: number): boolean {
  for (let i = 0; i < values.length; i++)
    for (let j = i + 1; j < values.length; j++)
      if ((values[i] ?? 0) + (values[j] ?? 0) === target) return true;
  return false;
}

/** Every run, which is what the sliding window exists to avoid. */
function refLongest(values: number[], limit: number): number {
  let best = 0;
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    for (let j = i; j < values.length; j++) {
      sum += values[j] ?? 0;
      if (sum <= limit) best = Math.max(best, j - i + 1);
    }
  }
  return best;
}

/** Every run again, for the maximum sum rather than the longest legal one. */
function refBest(values: number[]): number {
  let best = -Infinity;
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    for (let j = i; j < values.length; j++) {
      sum += values[j] ?? 0;
      best = Math.max(best, sum);
    }
  }
  return best;
}

describe('Two pointers: pair sum', () => {
  it('agrees with checking every pair, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = twoPointers.generateInput(seed);
      const trace = twoPointers.run(input);
      expect(result(trace).found, `seed ${seed}`).toBe(refPair(input.values, input.target));
    }
  });

  it('reports a pair that is really at those indices and really sums to the target', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = twoPointers.generateInput(seed);
      const trace = twoPointers.run(input);
      if (result(trace).found !== true) continue;
      const [i = 0, j = 0] = String(result(trace).at)
        .split(', ')
        .map((v) => Number(v));
      expect(i, `seed ${seed}: indices should differ`).not.toBe(j);
      expect((input.values[i] ?? 0) + (input.values[j] ?? 0), `seed ${seed}`).toBe(input.target);
    }
  });
});

describe('Sliding window: longest run under a limit', () => {
  it('agrees with checking every run, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = slidingWindow.generateInput(seed);
      const trace = slidingWindow.run(input);
      expect(result(trace).longest, `seed ${seed}`).toBe(refLongest(input.values, input.target));
    }
  });

  it('reports a run that is really that long and really within the limit', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = slidingWindow.generateInput(seed);
      const trace = slidingWindow.run(input);
      const longest = Number(result(trace).longest);
      if (longest === 0) continue;
      const from = Number(result(trace).from);
      const to = Number(result(trace).to);
      expect(to - from + 1, `seed ${seed}: the span is not the length reported`).toBe(longest);
      const sum = input.values.slice(from, to + 1).reduce((a, b) => a + b, 0);
      expect(sum, `seed ${seed}: the run is over the limit`).toBeLessThanOrEqual(input.target);
    }
  });

  /**
   * The inner loop is what makes this look quadratic; the whole claim is that the left edge
   * moves at most n times in total. A version that rescanned would still get every answer
   * right, so the answers cannot show it — the number of steps can.
   */
  it('takes a number of steps that grows with n, not with n squared', () => {
    const sizes = [6, 12, 24].map((size) => {
      const values = Array.from({ length: size }, (_, i) => ((i * 7) % 13) + 1);
      const limit = 20;
      return slidingWindow.run({ values, target: limit }).events.length;
    });
    const first = sizes[0] ?? 1;
    const lastSize = sizes[sizes.length - 1] ?? 1;
    // four times the values should cost roughly four times the steps, not sixteen
    expect(lastSize / first, `${String(first)} then ${String(lastSize)} steps`).toBeLessThan(8);
  });
});

describe("Maximum subarray (Kadane's)", () => {
  it('agrees with checking every run, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = kadane.generateInput(seed);
      const trace = kadane.run(input);
      expect(result(trace).best, `seed ${seed}`).toBe(refBest(input.values));
    }
  });

  it('reports a run that really adds to what it claims', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = kadane.generateInput(seed);
      const trace = kadane.run(input);
      const from = Number(result(trace).from);
      const to = Number(result(trace).to);
      const sum = input.values.slice(from, to + 1).reduce((a, b) => a + b, 0);
      expect(sum, `seed ${seed}: ${String(from)}..${String(to)}`).toBe(Number(result(trace).best));
    }
  });

  it('answers the least-bad value when every value is negative', () => {
    const values = [-8, -3, -11, -4];
    const trace = kadane.run({ values });
    expect(result(trace).best, 'zero would mean an empty run, which is not allowed').toBe(-3);
    expect(result(trace).from).toBe(1);
  });
});

describe('the last frame', () => {
  const styles = (trace: Trace<'array'>): string[] =>
    last(trace)
      .highlights.filter((h) => h.indices.length > 0)
      .map((h) => h.style);

  /**
   * Three pages before these ones shipped with a highlight left over from the step that
   * created it, so the finished screen argued with itself: a bar still flagged as the one
   * being compared, sitting beside the bar holding the answer.
   */
  it.each([
    ['Two pointers', twoPointers],
    ['Sliding window', slidingWindow],
    ['Kadane', kadane],
  ])('%s keeps no working highlight past the step that owns it', (_name, meta: AlgorithmMeta) => {
    for (let seed = 1; seed <= 8; seed++) {
      const left = styles(meta.run(meta.generateInput(seed)) as Trace<'array'>);
      expect(left, `seed ${seed}`).not.toContain('compare');
    }
  });

  /**
   * The ruled-out region is the whole argument for two pointers: each move kills a band of
   * pairs, not one value. A highlight replaces the ids for its style, so emitting only the
   * value just dropped would leave a single pale bar and no sense of a region at all.
   */
  it('two pointers mutes everything both ends have walked past, not just the last value', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = twoPointers.generateInput(seed);
      const trace = twoPointers.run(input);
      const muted = last(trace).highlights.find((h) => h.style === 'muted')?.indices ?? [];
      const found = last(trace).highlights.find((h) => h.style === 'found')?.indices ?? [];
      const [lo = 0, hi = 0] = [...found].sort((a, b) => a - b);
      if (found.length !== 2) {
        expect(muted, `seed ${seed}: nothing found, so nothing survives`).toHaveLength(
          input.values.length,
        );
        continue;
      }
      const outside = input.values.map((_, i) => i).filter((i) => i < lo || i > hi);
      expect(
        [...muted].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual(outside);
    }
  });
});

describe.each([
  ['Two pointers', twoPointers],
  ['Sliding window', slidingWindow],
  ['Kadane', kadane],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });
});
