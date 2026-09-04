import { describe, expect, it } from 'vitest';
import { bubbleSort } from '@/algorithms/sorting/bubbleSort';
import { cocktailSort } from '@/algorithms/sorting/cocktailSort';
import { combSort } from '@/algorithms/sorting/combSort';
import { gnomeSort } from '@/algorithms/sorting/gnomeSort';
import { insertionSort } from '@/algorithms/sorting/insertionSort';
import { shellSort } from '@/algorithms/sorting/shellSort';
import type { SortInput } from '@/algorithms/sorting/types';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { describeSortingAlgorithm } from './harness';

describeSortingAlgorithm(cocktailSort);
describeSortingAlgorithm(gnomeSort);
describeSortingAlgorithm(combSort);
describeSortingAlgorithm(shellSort);

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** Every page emits a compare event when it consults two values, so this is comparable. */
const compares = (meta: AlgorithmMeta<'array', SortInput>, values: number[]): number =>
  meta.run({ values }).events.filter((e) => e.type === 'compare').length;

/**
 * One small value stranded at the far end. Bubble sort moves it one place per pass, so it
 * needs a pass per element — this is the input every sort on this page was invented to beat,
 * and correctness alone cannot tell any of them apart.
 */
const turtle = (n: number): number[] => [...Array.from({ length: n - 1 }, (_, i) => i + 2), 1];

describe('what each one is for', () => {
  it('cocktail shaker beats bubble sort on a value stranded at the end', () => {
    const values = turtle(20);
    expect(
      compares(cocktailSort, values),
      `cocktail ${String(compares(cocktailSort, values))} against bubble ${String(
        compares(bubbleSort, values),
      )}`,
    ).toBeLessThan(compares(bubbleSort, values));
  });

  /**
   * Comb sort beats bubble sort on the same input, but loses to cocktail shaker on it — a
   * single straggler at the end is exactly what one backward sweep fixes, while comb pays for
   * a full pass at every gap on the way down. Its advantage is over many stragglers, not one.
   */
  it('comb sort beats bubble sort on the same input, though cocktail beats them both', () => {
    const values = turtle(20);
    expect(compares(combSort, values)).toBeLessThan(compares(bubbleSort, values));
    expect(compares(cocktailSort, values)).toBeLessThan(compares(combSort, values));
  });

  it('comb sort beats cocktail shaker once the disorder is spread about', () => {
    const values = Array.from({ length: 40 }, (_, i) => ((i * 17) % 40) + 1);
    expect(
      compares(combSort, values),
      `comb ${String(compares(combSort, values))} against cocktail ${String(
        compares(cocktailSort, values),
      )}`,
    ).toBeLessThan(compares(cocktailSort, values));
  });

  /**
   * Shell sort exists to spare insertion sort its long carries. A reverse-sorted array is
   * insertion sort's worst case — every value must travel the whole way — and is where the
   * wide gaps should show the largest saving.
   */
  it('shell sort makes far fewer comparisons than insertion sort on reversed input', () => {
    const values = Array.from({ length: 24 }, (_, i) => 24 - i);
    const shell = Number(panel(shellSort.run({ values }), 'work').comparisons);
    const insertion = compares(insertionSort, values);
    expect(shell, `shell ${String(shell)} against insertion ${String(insertion)}`).toBeLessThan(
      insertion / 2,
    );
  });

  /**
   * Gnome sort is insertion sort with the inner loop folded away, so it must make exactly as
   * many swaps as there are inversions — the same count insertion sort makes. An exact
   * number, not a tendency.
   */
  it('gnome sort steps back exactly once per inversion', () => {
    const inversions = (values: number[]): number => {
      let count = 0;
      for (let i = 0; i < values.length; i++)
        for (let j = i + 1; j < values.length; j++)
          if ((values[i] ?? 0) > (values[j] ?? 0)) count++;
      return count;
    };
    for (let seed = 1; seed <= 8; seed++) {
      const input = gnomeSort.generateInput(seed);
      expect(Number(panel(gnomeSort.run(input), 'walk').backwards), `seed ${seed}`).toBe(
        inversions(input.values),
      );
    }
    expect(Number(panel(gnomeSort.run({ values: [3, 2, 1] }), 'walk').backwards)).toBe(3);
    expect(Number(panel(gnomeSort.run({ values: [1, 2, 3] }), 'walk').backwards)).toBe(0);
  });

  /**
   * Both are adaptive: sorted input costs one walk of the array. Cocktail's is two sweeps,
   * since it commits to the pair before checking whether anything moved.
   */
  it('gnome sort walks an already sorted array once and stops', () => {
    const values = Array.from({ length: 16 }, (_, i) => i + 1);
    expect(compares(gnomeSort, values)).toBeLessThanOrEqual(values.length);
  });

  it('cocktail shaker settles an already sorted array in a single round of two sweeps', () => {
    const values = Array.from({ length: 16 }, (_, i) => i + 1);
    expect(compares(cocktailSort, values)).toBeLessThanOrEqual(2 * values.length);
  });

  /**
   * Comb sort's loop ends only when a gap of 1 completes with no swap. Shrinking the gap
   * alone proves nothing, so a version that stopped as soon as the gap reached 1 would leave
   * inputs unsorted — the final clean pass is what makes it a sort at all.
   */
  it('comb sort always ends on a gap of 1 that changed nothing', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = combSort.generateInput(seed);
      expect(Number(panel(combSort.run(input), 'work').gap), `seed ${seed}`).toBe(1);
    }
  });
});

/**
 * Gnome sort settles nothing until it finishes. The walk can always be sent back into ground
 * it has already covered by a small value further on, so marking the walked prefix as being
 * in final position claims something that is not yet true — it is a range, not a settlement.
 */
describe('what gnome sort may claim, and when', () => {
  it('never marks a partial prefix settled — it is all of it or none', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = gnomeSort.generateInput(seed);
      const trace = gnomeSort.run(input);
      const n = input.values.length;
      const partial = trace.snapshots.filter((s) => s.sorted.length > 0 && s.sorted.length < n);
      expect(
        partial.length,
        `seed ${seed}: ${String(partial.length)} frames claimed part of the array settled`,
      ).toBe(0);
      expect(last(trace).sorted).toHaveLength(n);
    }
  });
});

describe('the last frame', () => {
  it.each([
    ['Cocktail', cocktailSort],
    ['Gnome', gnomeSort],
    ['Comb', combSort],
    ['Shell', shellSort],
  ])('%s keeps no working highlight past the step that owns it', (_name, meta) => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = last(meta.run(meta.generateInput(seed)))
        .highlights.filter((h) => h.indices.length > 0)
        .map((h) => h.style);
      expect(left, `seed ${seed}`).toEqual([]);
    }
  });
});
