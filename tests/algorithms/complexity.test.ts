import { describe, expect, it } from 'vitest';
import { caseAnalysis } from '@/algorithms/complexity/caseAnalysis';
import {
  caseValues,
  generateCaseInput,
  predictions,
  referenceCounts,
  SHAPES,
  type CaseInput,
} from '@/algorithms/complexity/caseInput';
import { growthRates } from '@/algorithms/complexity/growthRates';
import {
  generateGrowthInput,
  GROWTH,
  humanTime,
  rateOf,
  SIZES,
} from '@/algorithms/complexity/growthInput';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = <K extends 'grid' | 'array'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const aux = (state: { auxiliary: Record<string, { state: unknown }> }, name: string): unknown =>
  state.auxiliary[name]?.state;

describe('How growth rates feel', () => {
  it('fills every cell with the time that many steps would take', () => {
    // Checked against the formatter applied to the definition, so a cell holding the right-looking
    // string for the wrong function, or the right function at the wrong n, is caught.
    for (const rate of ['a million', 'a billion', 'a trillion']) {
      const grid = last(growthRates.run({ rate }));
      const perSecond = rateOf({ rate });
      GROWTH.forEach((f, row) => {
        SIZES.forEach((n, col) => {
          expect(grid.cells[row]?.[col], `${rate}: ${f.name} at ${String(n)}`).toBe(
            humanTime(f.steps(n), perSecond),
          );
        });
      });
    }
  });

  it('is the six functions it claims to be', () => {
    // Stated independently of GROWTH, because the table test reads its expectations out of the
    // same list it is checking: swapping n log n for n moved both sides together and nothing
    // failed. These numbers come from the definitions, not from the code under test.
    const want: [string, number, number][] = [
      ['lgn', 1024, 10],
      ['n', 1000, 1000],
      ['nlgn', 1024, 10_240],
      ['n²', 100, 10_000],
      ['n³', 100, 1_000_000],
      ['2^n', 10, 1024],
    ];
    for (const [label, n, steps] of want) {
      const f = GROWTH.find((one) => one.label === label);
      expect(f, `a row labelled ${label}`).toBeDefined();
      expect(f?.steps(n), `${label} at ${String(n)}`).toBeCloseTo(steps, 6);
    }
    expect(GROWTH).toHaveLength(want.length);
  });

  it('is a table whose every column gets worse downwards', () => {
    // The ordering is the whole content of the table, and it is a property of the functions
    // rather than of the page: log n <= n <= n log n <= n^2 <= n^3 <= 2^n at every size shown.
    for (const n of SIZES) {
      const steps = GROWTH.map((f) => f.steps(n));
      for (let i = 1; i < steps.length; i++)
        expect(
          steps[i],
          `${GROWTH[i]?.name} vs ${GROWTH[i - 1]?.name} at ${String(n)}`,
        ).toBeGreaterThanOrEqual(steps[i - 1] ?? 0);
    }
  });

  it('says a faster machine buys a column, not a row', () => {
    // The lesson the page is for: a thousand-fold faster machine moves the wall a little way
    // along, and never rescues the exponential row.
    const slow = last(growthRates.run({ rate: 'a million' }));
    const fast = last(growthRates.run({ rate: 'a trillion' }));
    const exponential = GROWTH.length - 1;
    const biggest = SIZES.length - 1;
    expect(slow.cells[exponential]?.[biggest]).toBe('forever');
    expect(fast.cells[exponential]?.[biggest]).toBe('forever');
    // Linear at a million items, on the other hand, goes from noticeable to instant.
    const linear = 1;
    expect(slow.cells[linear]?.[biggest]).not.toBe(fast.cells[linear]?.[biggest]);
  });

  it('formats a time as something a person can picture', () => {
    expect(humanTime(1_000, 1e9)).toBe('1µs');
    expect(humanTime(1e9, 1e9)).toBe('1s');
    expect(humanTime(60e9, 1e9)).toBe('1min');
    expect(humanTime(86_400e9, 1e9)).toBe('1d');
    // The cell is about seven characters wide, so nothing may reach for exponent notation early.
    expect(humanTime(100_000, 1e9)).toBe('100µs');
    expect(humanTime(1e14, 1e9)).toBe('1.2d');
    expect(humanTime(Number.POSITIVE_INFINITY, 1e9)).toBe('forever');
    // Longer than the universe has existed is not a number worth printing.
    expect(humanTime(2 ** 200, 1e9)).toBe('forever');
  });

  it('reports which rates survive a million items', () => {
    const trace = growthRates.run({ rate: 'a billion' });
    const summary = aux(last(trace), 'at a million') as Record<string, string>;
    expect(summary['still usable']).toContain('log n');
    expect(summary['still usable']).toContain('n');
    expect(summary['ruled out']).toContain('n³');
    expect(summary['ruled out']).toContain('2ⁿ');
    expect(summary['still usable']).not.toContain('n³');
  });

  it('never generates a rate that flattens the table', () => {
    // A trillion steps a second puts almost every cell under a microsecond, and the cliff the
    // page is about vanishes. It stays available in the dropdown; it is just never the default.
    for (let seed = 0; seed < 8; seed++) {
      const rate = rateOf(generateGrowthInput(seed));
      const ruledOut = GROWTH.filter((f) => f.steps(1_000_000) / rate > 60);
      expect(ruledOut.length, `seed ${String(seed)} shows a cliff`).toBeGreaterThanOrEqual(2);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const input = generateGrowthInput(seed);
      const a = growthRates.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(growthRates.run(input).events));
      expectValidLineReferences(growthRates, a);
    }
  });
});

describe('Best, average and worst case', () => {
  const run = (input: CaseInput) => caseAnalysis.run(input);
  const counted = (input: CaseInput) => aux(last(run(input)), 'counted') as Record<string, number>;

  it('counts what a separate implementation counts', () => {
    for (const shape of SHAPES)
      for (let size = 4; size <= 12; size++) {
        const input: CaseInput = { shape, size, seed: size };
        const ref = referenceCounts(caseValues(input));
        const mine = counted(input);
        expect(mine.comparisons, `${shape} n=${String(size)}`).toBe(ref.comparisons);
        expect(mine.shifts, `${shape} n=${String(size)}`).toBe(ref.shifts);
      }
  });

  it('hits the closed forms exactly at the two extremes', () => {
    // Not "about n-1" but exactly it: sorted input costs one comparison per value and no shifts,
    // and reversed input costs the full triangle. These are the numbers the explainer quotes.
    for (let size = 4; size <= 12; size++) {
      const guess = predictions(size);
      const best = counted({ shape: 'sorted', size, seed: 1 });
      expect(best.comparisons, `sorted n=${String(size)}`).toBe(guess.best);
      expect(best.shifts).toBe(0);
      const worst = counted({ shape: 'reversed', size, seed: 1 });
      expect(worst.comparisons, `reversed n=${String(size)}`).toBe(guess.worst);
      expect(worst.shifts).toBe(guess.worst);
    }
  });

  it('leaves the average strictly between the two, on every seed', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input: CaseInput = { shape: 'random', size: 10, seed };
      const guess = predictions(10);
      const mine = counted(input);
      expect(mine.comparisons, `seed ${String(seed)}`).toBeGreaterThan(guess.best);
      expect(mine.comparisons, `seed ${String(seed)}`).toBeLessThan(guess.worst);
    }
  });

  it('sorts the values, whichever case it is', () => {
    // The counts are the subject, but a page that miscounted by mis-sorting would be worthless.
    for (const shape of SHAPES) {
      const input: CaseInput = { shape, size: 9, seed: 3 };
      const snapshot = last(run(input));
      const drawn = snapshot.elements.map((e) => e.value);
      expect(drawn, shape).toEqual(referenceCounts(caseValues(input)).sorted);
    }
  });

  it('hands all three shapes the same values, so only the order differs', () => {
    // Otherwise the three counts could differ because the numbers changed, not the arrangement.
    const sets = SHAPES.map((shape) =>
      [...caseValues({ shape, size: 8, seed: 5 })].sort((a, b) => a - b),
    );
    expect(sets[1]).toEqual(sets[0]);
    expect(sets[2]).toEqual(sets[0]);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [0, 1, 2, 3]) {
      const input = generateCaseInput(seed);
      const a = caseAnalysis.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(caseAnalysis.run(input).events));
      expectValidLineReferences(caseAnalysis, a);
    }
    for (const shape of SHAPES)
      expectValidLineReferences(caseAnalysis, caseAnalysis.run({ shape, size: 4, seed: 1 }));
  });
});
