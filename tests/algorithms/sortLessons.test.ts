import { describe, expect, it } from 'vitest';
import { bogoSort } from '@/algorithms/sorting/bogoSort';
import { stabilityDemo } from '@/algorithms/sorting/stabilityDemo';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastArray = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = lastArray(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const rows = (trace: Trace<'composite'>): number[][] => {
  const snapshot = trace.snapshots.at(-1) ?? trace.initial;
  return snapshot.panels
    .filter((p) => p.kind === 'array')
    .map((p) => p.state.elements.map((e) => e.value));
};

const composite = (trace: Trace<'composite'>, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots.at(-1) ?? trace.initial;
  const state = snapshot.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const key = (v: number): number => Math.floor(v / 10);
const arrival = (v: number): number => v % 10;

describe('Bogo sort', () => {
  it('finishes sorted, or stops having said so, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = bogoSort.generateInput(seed);
      const trace = bogoSort.run(input);
      const out = lastArray(trace).elements.map((e) => e.value);
      const finished = panel(trace, 'attempts').finished === true;
      if (finished) expect(out, `seed ${seed}`).toEqual([...input.values].sort((a, b) => a - b));
      // whether it finished or gave up, it never claims to have sorted something it has not
      expect(lastArray(trace).sorted.length > 0, `seed ${seed}`).toBe(finished);
    }
  });

  /** Already sorted is the one input it is good at: it checks once and stops. */
  it('does no shuffling at all on input already in order', () => {
    const trace = bogoSort.run({ values: [1, 2, 3, 4, 5] });
    expect(panel(trace, 'attempts').shuffles).toBe(0);
    expect(panel(trace, 'attempts').finished).toBe(true);
  });

  /**
   * The lesson is factorial growth, so the page has to state the number of orderings and it
   * has to be right — that number is the whole argument.
   */
  it('reports the number of orderings, which is n factorial', () => {
    for (const size of [3, 4, 5, 6]) {
      const values = Array.from({ length: size }, (_, i) => size - i);
      const expected = Array.from({ length: size }, (_, i) => i + 1).reduce((a, b) => a * b, 1);
      expect(panel(bogoSort.run({ values }), 'attempts').orderings, `n = ${String(size)}`).toBe(
        expected,
      );
    }
  });

  it('is deterministic and references only real source lines', () => {
    const input = bogoSort.generateInput(4);
    expect(bogoSort.run(input)).toEqual(bogoSort.run(input));
    expectValidLineReferences(bogoSort, bogoSort.run(input));
  });
});

describe('Stable and unstable, side by side', () => {
  const sortedByKey = (out: number[]): boolean =>
    out.every((v, i) => i === 0 || key(out[i - 1] ?? 0) <= key(v));

  const keptArrival = (out: number[]): boolean =>
    out.every(
      (v, i) => i === 0 || key(out[i - 1] ?? 0) !== key(v) || arrival(out[i - 1] ?? 0) < arrival(v),
    );

  it('sorts both rows by key, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const trace = stabilityDemo.run(stabilityDemo.generateInput(seed));
      const [stable = [], unstable = []] = rows(trace);
      expect(sortedByKey(stable), `seed ${seed}: stable row`).toBe(true);
      expect(sortedByKey(unstable), `seed ${seed}: unstable row`).toBe(true);
    }
  });

  it('keeps the same values in both rows', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = stabilityDemo.generateInput(seed);
      const [stable = [], unstable = []] = rows(stabilityDemo.run(input));
      const asc = (a: number, b: number): number => a - b;
      expect([...stable].sort(asc), `seed ${seed}`).toEqual([...input.values].sort(asc));
      expect([...unstable].sort(asc), `seed ${seed}`).toEqual([...input.values].sort(asc));
    }
  });

  /** The stable row must never lose arrival order — that is the definition being demonstrated. */
  it('never loses arrival order in the stable row, on any seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const [stable = []] = rows(stabilityDemo.run(stabilityDemo.generateInput(seed)));
      expect(keptArrival(stable), `seed ${seed}`).toBe(true);
    }
  });

  /**
   * A demo whose unstable row happens to behave demonstrates nothing, and the seed a visitor
   * lands on is not a seed I get to choose. So every seed has to show the difference, not
   * most of them — the generator checks its candidate against selection sort before offering
   * it, and falls back to an arrangement that always breaks.
   */
  it('breaks arrival order in the unstable row on every seed, not just most', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const [, unstable = []] = rows(stabilityDemo.run(stabilityDemo.generateInput(seed)));
      expect(keptArrival(unstable), `seed ${seed} showed no difference between the rows`).toBe(
        false,
      );
    }
  });

  it('reports which row kept the order, agreeing with the rows themselves', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const trace = stabilityDemo.run(stabilityDemo.generateInput(seed));
      const [stable = [], unstable = []] = rows(trace);
      const state = composite(trace, 'order');
      expect(state['stable row kept arrival order'], `seed ${seed}`).toBe(keptArrival(stable));
      expect(state['unstable row kept it'], `seed ${seed}`).toBe(keptArrival(unstable));
    }
  });

  it('is deterministic and references only real source lines', () => {
    const input = stabilityDemo.generateInput(4);
    expect(stabilityDemo.run(input)).toEqual(stabilityDemo.run(input));
    expectValidLineReferences(stabilityDemo, stabilityDemo.run(input));
  });
});
