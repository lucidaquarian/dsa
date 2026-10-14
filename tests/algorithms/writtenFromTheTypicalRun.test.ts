import { describe, expect, it } from 'vitest';
import { kadane } from '@/algorithms/arrays/kadane';
import { generateSignedInput } from '@/algorithms/arrays/input';
import { largestRectangle } from '@/algorithms/arrays/largestRectangle';
import { blockSize, generateSqrtInput } from '@/algorithms/arrays/blockInput';
import { generateHeights, generateWindowInput } from '@/algorithms/arrays/monotonicInput';
import { slidingWindowMax } from '@/algorithms/arrays/slidingWindowMax';
import { sqrtDecomposition } from '@/algorithms/arrays/sqrtDecomposition';
import { bucketSort } from '@/algorithms/sorting/bucketSort';
import { generateSortInput } from '@/algorithms/sorting/input';
import { introSort } from '@/algorithms/sorting/introSort';
import { quickSort } from '@/algorithms/sorting/quickSort';
import { radixMsd } from '@/algorithms/sorting/radixMsd';
import { selectionSort } from '@/algorithms/sorting/selectionSort';
import { stabilityDemo } from '@/algorithms/sorting/stabilityDemo';
import type { ArraySnapshot, GridSnapshot, Trace } from '@/engine/trace';

/**
 * Eight pages written from the run they usually get.
 *
 * Each of these sentences and figures is true of the picture its author had in front of them —
 * a histogram whose bars all differ, a window whose deque empties, a query that stops short of
 * the array's edge, an array that is not already sorted. None of them is true of the run the
 * page also reaches. The monotonic stack pops on `>=` and then calls the equal bar "shorter";
 * Kadane's restart test is strict and then calls a tie "better"; the sliding window closes by
 * accounting for every index when two are still in the deque beside it; sqrt decomposition says
 * "fewer than" a bound a block-aligned query sits exactly on; the stability page borrows
 * insertion sort's O(n) best while running a selection sort beside it; quick sort claims an
 * O(log n) stack while recursing on both sides with no cap; bucket sort labels four of its five
 * rows "6–5" when every value is the same; and MSD radix brackets the stretch a group is going
 * to occupy on a panel still showing the stretch it came from.
 *
 * What they have in common is the shape of the mistake, not the subject: a claim derived from
 * the typical case and then stated without one. So each test here derives the edge from the
 * definition — a second stack simulation, a three-line Kadane loop, an exhaustive band sweep,
 * a comparison count — and checks the page against it on an input that actually reaches it.
 * Two guards run throughout: the typical case must still be present (or the edge assertion is
 * vacuous), and the relation, not the wording, is what is asserted wherever a number is
 * available to assert it.
 */

/** Every sentence a trace puts on screen, in order, with its line. */
const said = (trace: Trace): { line: number; message: string }[] =>
  trace.events.flatMap((e) =>
    e.message === undefined ? [] : [{ line: e.line ?? 0, message: e.message }],
  );

const arrayPanel = (snapshot: Trace<'composite'>['initial']): ArraySnapshot => {
  const panel = snapshot.panels.find((p) => p.kind === 'array');
  if (!panel) throw new Error('no array panel');
  return panel.state;
};

const gridPanel = (snapshot: Trace<'composite'>['initial']): GridSnapshot => {
  const panel = snapshot.panels.find((p) => p.kind === 'grid');
  if (!panel) throw new Error('no grid panel');
  return panel.state;
};

const styled = (snapshot: ArraySnapshot, style: string): number[] =>
  snapshot.highlights.find((h) => h.style === style)?.indices ?? [];

describe('Largest rectangle: the bar that met its own height', () => {
  /** The stack the listing describes, run again here, classifying each pop by its comparison. */
  interface Pop {
    top: number;
    at: number;
    left: number;
    width: number;
    tie: boolean;
  }

  function popsOf(h: readonly number[]): Pop[] {
    const out: Pop[] = [];
    const stack: number[] = [];
    for (let i = 0; i <= h.length; i++) {
      const height = i === h.length ? 0 : (h[i] ?? 0);
      while (stack.length > 0 && (h[stack[stack.length - 1] ?? 0] ?? 0) >= height) {
        const top = stack.pop() ?? 0;
        const left = stack.length === 0 ? -1 : (stack[stack.length - 1] ?? -1);
        out.push({ top, at: i, left, width: i - left - 1, tie: (h[top] ?? 0) === height });
      }
      stack.push(i);
    }
    return out;
  }

  /** The O(n²) definition of one bar's rectangle: spread until something strictly shorter. */
  function widestAt(h: readonly number[], index: number): number {
    const height = h[index] ?? 0;
    let from = index;
    let to = index;
    while (from > 0 && (h[from - 1] ?? 0) >= height) from--;
    while (to < h.length - 1 && (h[to + 1] ?? 0) >= height) to++;
    return (to - from + 1) * height;
  }

  // Seed 0 is the shipped default and holds one tie; seed 53 holds a run of four equal bars,
  // which is the case that makes "the wider span" false and "a wider span" true.
  const SEEDS = [0, 53];

  it('reaches both comparisons on the seeds these claims are pinned at', () => {
    for (const seed of SEEDS) {
      const pops = popsOf(generateHeights(seed).values);
      expect(
        pops.some((p) => p.tie),
        `seed ${String(seed)}`,
      ).toBe(true);
      expect(
        pops.some((p) => !p.tie),
        `seed ${String(seed)}`,
      ).toBe(true);
    }
  });

  it('says "shorter" only where the bar it met was shorter', () => {
    for (const seed of SEEDS) {
      const input = generateHeights(seed);
      const pops = popsOf(input.values);
      const frames = said(largestRectangle.run(input)).filter((s) => s.line === 9);
      expect(frames.length, `seed ${String(seed)}`).toBe(pops.length);
      frames.forEach(({ message }, k) => {
        const pop = pops[k];
        if (!pop) throw new Error('missing pop');
        const where = `seed ${String(seed)}, pop ${String(k)}`;
        expect(message.includes('has met something shorter'), where).toBe(!pop.tie);
        expect(message.includes('its rectangle is settled'), where).toBe(!pop.tie);
      });
    }
  });

  it('promises a wider span to the equal bar, and that bar gets one', () => {
    for (const seed of SEEDS) {
      const input = generateHeights(seed);
      const heights = input.values;
      const pops = popsOf(heights);
      const frames = said(largestRectangle.run(input)).filter((s) => s.line === 9);
      let checked = 0;
      pops.forEach((pop, k) => {
        if (!pop.tie) return;
        // The bar the tie frame names is `pop.at`; find where that bar is itself settled.
        const later = pops.find((p) => p.top === pop.at);
        if (!later) throw new Error('the equal bar is never popped');
        expect(later.left, `seed ${String(seed)}`).toBe(pop.left);
        expect(later.width, `seed ${String(seed)}`).toBeGreaterThan(pop.width);
        expect(heights[later.top] ?? 0, `seed ${String(seed)}`).toBe(heights[pop.top] ?? 0);
        // The two widths the page prints are those two numbers, in that order.
        expect(frames[k]?.message).toContain(`${String(pop.width)} bars wide`);
        expect(frames[pops.indexOf(later)]?.message).toContain(`${String(later.width)} bars wide`);
        checked++;
      });
      expect(checked, `seed ${String(seed)}`).toBeGreaterThan(0);
    }
  });

  /**
   * A run of three or more equal bars is what rules out the definite article: the bar named by
   * one tie frame is tie-popped itself, so what it is credited is wider but still not its widest.
   * Seed 53 has four bars of height 2 and only the last is settled against the true span.
   */
  it('does not promise the equal bar its widest rectangle', () => {
    const input = generateHeights(53);
    const heights = input.values;
    const pops = popsOf(heights);
    const frames = said(largestRectangle.run(input)).filter((s) => s.line === 9);
    const chained = pops.filter((pop) => {
      if (!pop.tie) return false;
      const later = pops.find((p) => p.top === pop.at);
      return (
        later !== undefined &&
        later.width * (heights[later.top] ?? 0) < widestAt(heights, later.top)
      );
    });
    expect(chained.length).toBeGreaterThan(0);
    for (const pop of chained) {
      const message = frames[pops.indexOf(pop)]?.message ?? '';
      expect(message).toContain('a wider span');
      expect(message).not.toContain('the wider span');
    }
  });

  /**
   * The best-so-far note is a bare "that", so where it sits decides what it points at. A tie
   * frame goes on to credit a wider span to another bar, and the note left after that clause
   * reads as naming the wider span — the one area on the frame that is not the best so far.
   */
  it('keeps the best-so-far note beside the area it is about', () => {
    let checked = 0;
    for (const seed of SEEDS) {
      const input = generateHeights(seed);
      const pops = popsOf(input.values);
      const frames = said(largestRectangle.run(input)).filter((s) => s.line === 9);
      pops.forEach((pop, k) => {
        const message = frames[k]?.message ?? '';
        if (!pop.tie || !message.includes('best so far')) return;
        const where = `seed ${String(seed)}, pop ${String(k)}`;
        expect(message, where).toContain('That area is the best so far.');
        expect(message.indexOf('best so far'), where).toBeLessThan(
          message.indexOf('a wider span is credited'),
        );
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('Sliding window maximum: the indices still in the deque', () => {
  const SEEDS = [1, 2, 3, 7, 11];

  const work = (trace: Trace<'array'>): Record<string, number> => {
    const state = (trace.snapshots.at(-1) ?? trace.initial).auxiliary.work?.state;
    return typeof state === 'object' && state !== null ? (state as Record<string, number>) : {};
  };

  it('always ends with indices that never left', () => {
    for (const seed of SEEDS) {
      const input = generateWindowInput(seed);
      expect(
        work(slidingWindowMax.run(input))['deque at end'],
        `seed ${String(seed)}`,
      ).toBeGreaterThan(0);
    }
  });

  it('closes on three tallies that account for every index', () => {
    for (const seed of SEEDS) {
      const input = generateWindowInput(seed);
      const trace = slidingWindowMax.run(input);
      const w = work(trace);
      const dropped = w['dropped as smaller'] ?? -1;
      const slid = w['slid out'] ?? -1;
      const left = w['deque at end'] ?? -1;
      const where = `seed ${String(seed)}`;
      expect(dropped + slid + left, where).toBe(input.values.length);
      // The two removals alone fall short by exactly the survivors, which is why the closing
      // sentence has to name all three rather than claim every index left.
      expect(dropped + slid, where).toBeLessThan(input.values.length);

      const closing = said(trace).at(-1)?.message ?? '';
      expect(closing, where).not.toMatch(/entered the deque once and left once/);
      expect(closing, where).toContain('left at most once');
      expect(closing, where).toContain(`${String(dropped)} value`);
      expect(closing, where).toContain(`${String(slid)} value`);
      expect(closing, where).toContain(
        `${String(left)} ${left === 1 ? 'index' : 'indices'} still waiting at the end`,
      );
    }
  });
});

describe("Kadane's: the run that carries in nothing", () => {
  /** Kadane straight from the definition, reporting both candidates at each index. */
  function steps(values: readonly number[]): { value: number; extended: number; here: number }[] {
    const out: { value: number; extended: number; here: number }[] = [];
    let here = values[0] ?? 0;
    for (let i = 1; i < values.length; i++) {
      const value = values[i] ?? 0;
      const extended = here + value;
      here = value > extended ? value : extended;
      out.push({ value, extended, here });
    }
    return out;
  }

  // Seed 3 carries 0 into index 2; the hand input cancels a prefix exactly at index 2.
  const CASES: [string, number[]][] = [
    ['seed 3', generateSignedInput(3).values],
    ['hand [5,-5,3,-1]', [5, -5, 3, -1]],
  ];

  it('reaches both the tie and a strictly better extension', () => {
    for (const [name, values] of CASES) {
      const rows = steps(values);
      expect(
        rows.some((r) => r.extended === r.value),
        name,
      ).toBe(true);
      expect(
        rows.some((r) => r.extended > r.value),
        name,
      ).toBe(true);
    }
  });

  it('calls an extension better only when it is strictly better', () => {
    for (const [name, values] of CASES) {
      const rows = steps(values);
      const frames = said(kadane.run({ values })).filter((s) => s.line === 4);
      expect(frames.length, name).toBe(rows.length);
      frames.forEach(({ message }, k) => {
        const row = rows[k];
        if (!row) throw new Error('missing step');
        const where = `${name}, index ${String(k + 1)}`;
        if (row.value > row.extended) {
          expect(message, where).toContain('start again here');
          return;
        }
        if (row.extended === row.value) {
          expect(message, where).not.toContain('better than');
          expect(message, where).toContain(`exactly what ${String(row.value)} alone gives`);
        } else {
          expect(message, where).toContain(
            `extending gives ${String(row.here)}, better than ${String(row.value)} alone.`,
          );
          expect(row.here, where).toBeGreaterThan(row.value);
        }
      });
    }
  });

  /** The tie is not a restart, so the run drawn beside the sentence keeps the start it had. */
  it('keeps the earlier start on the run it draws at a tie', () => {
    for (const [name, values] of CASES) {
      const rows = steps(values);
      const trace = kadane.run({ values });
      const frames = trace.events.flatMap((e, k) =>
        e.line === 4 && e.message !== undefined ? [k] : [],
      );
      let checked = 0;
      rows.forEach((row, k) => {
        if (row.extended !== row.value) return;
        const index = frames[k];
        if (index === undefined) throw new Error('missing frame');
        // The `range` call follows the `say` in the same iteration, so the run the reader sees
        // beside the sentence is the one in the next frame.
        const at = trace.snapshots[index + 1] ?? trace.snapshots[index];
        expect(at?.ranges.run?.[0] ?? -1, `${name}, index ${String(k + 1)}`).toBeLessThan(k + 1);
        checked++;
      });
      expect(checked, name).toBeGreaterThan(0);
    }
  });
});

describe('Sqrt decomposition: the query that takes every block', () => {
  const wholeBlockFrames = (trace: Trace<'array'>): number =>
    trace.events.filter((e) => e.line === 13).length;

  /** The number the sentence states, and the quantifier it states it under. */
  const bound = (message: string): { word: string; value: number } => {
    const m = /there are ([a-z ]+?) (\d+) whole blocks/.exec(message);
    if (!m) throw new Error(`no bound in: ${message}`);
    return { word: m[1] ?? '', value: Number(m[2]) };
  };

  it('is the equality case on a block-aligned query over the whole array', () => {
    const values = Array.from({ length: 16 }, (_, i) => i + 1);
    const trace = sqrtDecomposition.run({ values, queryFrom: 0, queryTo: 15 });
    expect(wholeBlockFrames(trace)).toBe(Math.ceil(values.length / blockSize(values.length)));
  });

  it('states a bound the whole-block count satisfies', () => {
    const cases: [string, number[], number, number][] = [
      ['full span, n = 16', Array.from({ length: 16 }, (_, i) => i + 1), 0, 15],
      ['full span, n = 12', Array.from({ length: 12 }, (_, i) => i + 1), 0, 11],
    ];
    const seeded = generateSqrtInput(3);
    cases.push(['seed 3', seeded.values, seeded.queryFrom, seeded.queryTo]);
    for (const [name, values, queryFrom, queryTo] of cases) {
      const trace = sqrtDecomposition.run({ values, queryFrom, queryTo });
      const taken = wholeBlockFrames(trace);
      const closing =
        said(trace)
          .filter((s) => s.line === 15)
          .at(-1)?.message ?? '';
      expect(closing, name).toContain(`${String(taken)} whole block${taken === 1 ? '' : 's'},`);
      const stated = bound(closing);
      expect(stated.value, name).toBe(Math.ceil(values.length / blockSize(values.length)));
      if (stated.word === 'fewer than') expect(taken, name).toBeLessThan(stated.value);
      else if (stated.word === 'at most') expect(taken, name).toBeLessThanOrEqual(stated.value);
      else throw new Error(`unhandled quantifier "${stated.word}" in: ${closing}`);
    }
  });

  /** A seeded query stops short of the bound, so "at most" is not standing in for an equality. */
  it('leaves the bound unreached on a seeded query', () => {
    const input = generateSqrtInput(3);
    const taken = wholeBlockFrames(sqrtDecomposition.run(input));
    expect(taken).toBeLessThan(Math.ceil(input.values.length / blockSize(input.values.length)));
  });
});

describe('Stability demo: the sort that runs beside the adaptive one', () => {
  it('runs a selection sort in the listing it shows', () => {
    expect(stabilityDemo.source.ts).toContain('selectionSort(a,');
  });

  it('scans every remaining pair however sorted the input is', () => {
    for (const n of [4, 8, 16]) {
      const values = Array.from({ length: n }, (_, i) => i + 1);
      const asked = said(selectionSort.run({ values })).filter((s) =>
        s.message.startsWith('Is '),
      ).length;
      expect(asked, `n = ${String(n)}`).toBe((n * (n - 1)) / 2);
    }
    expect(selectionSort.complexity.time.best).toBe('O(n²)');
  });

  it('declares the case the pair of sorts actually reaches', () => {
    expect(stabilityDemo.complexity.time.best).toBe('O(n²)');
  });
});

describe('Radix sort (MSD): the cells the sentence names', () => {
  const SEEDS = [3, 5, 9];

  /** The values a sentence names, whichever of the three sentences it is. */
  const named = (message: string): number[] | null => {
    const split = /^Split (.+?) on the (?:units|tens|hundreds) digit/.exec(message);
    if (split) return (split[1] ?? '').split(', ').map(Number);
    const alone = /^(\d+) is alone in its bucket/.exec(message);
    if (alone) return [Number(alone[1])];
    const share = /^([\d, ]+) share every digit/.exec(message);
    if (share) return (share[1] ?? '').split(', ').map(Number);
    return null;
  };

  const firstWrite = (trace: Trace<'composite'>): number => {
    const at = trace.events.findIndex(
      (e) => e.type === 'panels' && e.events.some((p) => p.event.type === 'set'),
    );
    return at === -1 ? trace.events.length : at;
  };

  it('leaves the values panel untouched until the flatten', () => {
    for (const seed of SEEDS) {
      const input = generateSortInput(seed, 10, [1, 999]);
      const trace = radixMsd.run(input);
      const until = firstWrite(trace);
      expect(until, `seed ${String(seed)}`).toBeGreaterThan(0);
      for (let k = 0; k < until; k++) {
        const snapshot = trace.snapshots[k];
        if (!snapshot) continue;
        expect(
          arrayPanel(snapshot).elements.map((e) => e.value),
          `seed ${String(seed)}`,
        ).toEqual(input.values);
      }
    }
  });

  it('marks the values each sentence names, not the stretch they are headed for', () => {
    for (const seed of SEEDS) {
      const input = generateSortInput(seed, 10, [1, 999]);
      const trace = radixMsd.run(input);
      const until = firstWrite(trace);
      let checkedSplits = 0;
      let checkedSettled = 0;
      for (let k = 0; k < until; k++) {
        const snapshot = trace.snapshots[k];
        const message = trace.events[k]?.message;
        if (!snapshot || message === undefined) continue;
        const values = named(message);
        if (values === null) continue;
        const panel = arrayPanel(snapshot);
        const style = message.startsWith('Split ') ? 'compare' : 'sorted';
        const under = styled(panel, style).map((i) => panel.elements[i]?.value ?? -1);
        expect(under, `seed ${String(seed)}: ${message}`).toEqual(values);
        if (style === 'compare') checkedSplits++;
        else checkedSettled++;
      }
      expect(checkedSplits, `seed ${String(seed)}`).toBeGreaterThan(0);
      expect(checkedSettled, `seed ${String(seed)}`).toBeGreaterThan(0);
    }
  });

  /**
   * An overlay names cells by index, so the moment the flatten starts moving values between
   * those cells there is nothing left for it to be true of. The sweep therefore runs from the
   * first write-back to the last frame, not over the end state alone: the write-backs are
   * silent frames, and a stale overlay riding along with them says nothing out loud.
   */
  it('leaves no overlay standing once the flatten starts rewriting the panel', () => {
    for (const seed of SEEDS) {
      const trace = radixMsd.run(generateSortInput(seed, 10, [1, 999]));
      const from = firstWrite(trace);
      expect(from, `seed ${String(seed)}`).toBeLessThan(trace.snapshots.length);
      for (let k = from; k < trace.snapshots.length; k++) {
        const panel = arrayPanel(trace.snapshots[k] ?? trace.initial);
        const where = `seed ${String(seed)}, frame ${String(k)}`;
        expect(Object.keys(panel.ranges), where).toEqual([]);
        expect(
          panel.highlights.filter((h) => h.indices.length > 0),
          where,
        ).toEqual([]);
      }
    }
  });
});

describe('Bucket sort: the range too narrow to divide', () => {
  const labels = (values: number[]): string[] =>
    gridPanel(bucketSort.run({ values }).initial).rowLabels ?? [];

  const opening = (values: number[]): string => said(bucketSort.run({ values }))[0]?.message ?? '';

  // Every one of these is schema-legal: 4 to 24 values over [1, 99], no distinctness required.
  const NARROW: number[][] = [
    [5, 5, 5, 5],
    [1, 1, 1, 1],
    [99, 99, 99, 99],
    [5, 5, 6, 8],
    [40, 41, 42, 43],
    [7, 8, 7, 9, 8],
  ];
  const WIDE = [1, 99, 50, 25];

  it('never labels a row with a range that runs backwards', () => {
    for (const values of [...NARROW, WIDE]) {
      for (const label of labels(values)) {
        if (label === 'empty') continue;
        const [from, to] = label.split('–').map(Number);
        expect(from, `${JSON.stringify(values)}: ${label}`).toBeLessThanOrEqual(to ?? -1);
      }
    }
  });

  /**
   * The guard against labelling everything 'empty': a band a value lands in must be labelled
   * with an interval containing that value, which is the other half of the biconditional the
   * label leans on — backwards exactly when the band holds no whole number.
   */
  it('labels every band a value lands in with an interval holding it', () => {
    for (const values of [...NARROW, WIDE]) {
      const trace = bucketSort.run({ values });
      let checked = 0;
      for (const { message } of said(trace)) {
        const m = /^(\d+) falls in (\S+), so it joins bucket/.exec(message);
        if (!m) continue;
        const value = Number(m[1]);
        const label = m[2] ?? '';
        expect(label, `${JSON.stringify(values)}: ${message}`).not.toBe('empty');
        const [from, to] = label.split('–').map(Number);
        expect(value, message).toBeGreaterThanOrEqual(from ?? Number.POSITIVE_INFINITY);
        expect(value, message).toBeLessThanOrEqual(to ?? Number.NEGATIVE_INFINITY);
        checked++;
      }
      expect(checked, JSON.stringify(values)).toBe(values.length);
    }
  });

  it('counts the bands that can hold something, and says so only when some cannot', () => {
    for (const values of [...NARROW, WIDE]) {
      const rows = labels(values);
      const count = rows.length;
      const span = Math.max(...values) - Math.min(...values) + 1;
      const usable = rows.filter((l) => l !== 'empty').length;
      const where = JSON.stringify(values);
      expect(usable, where).toBe(Math.min(count, span));
      const message = opening(values);
      if (span < count) {
        expect(message, where).toContain(`${String(span)} band${span === 1 ? '' : 's'} can hold`);
        expect(message, where).toContain(
          `other ${String(count - span)} band${count - span === 1 ? '' : 's'} nothing at all`,
        );
      } else {
        expect(message, where).not.toContain('nothing at all');
      }
    }
  });
});

describe('Quick sort: the stack the listing actually builds', () => {
  const partitions = (values: number[]): string[] =>
    said(quickSort.run({ values }))
      .map((s) => s.message)
      .filter((m) => m.startsWith('Partition indices '));

  /**
   * `sort(0, k)` is reachable only from inside `sort(0, k + 1)`'s left branch, so n − 1 partition
   * frames all starting at index 0 are n − 1 frames nested inside one another.
   */
  it('nests one frame per value on a sorted array', () => {
    for (const n of [8, 12, 16]) {
      const found = partitions(Array.from({ length: n }, (_, i) => i + 1));
      expect(found.length, `n = ${String(n)}`).toBe(n - 1);
      expect(
        found.filter((m) => m.startsWith('Partition indices 0 to ')).length,
        `n = ${String(n)}`,
      ).toBe(n - 1);
    }
  });

  it('declares the stack that depth costs', () => {
    expect(quickSort.complexity.space).toBe('O(n)');
  });

  /** The contrast that keeps the rule narrow: a capped recursion may still claim O(log n). */
  it('leaves intro sort alone, which caps its own depth', () => {
    expect(introSort.source.ts).toContain('2 * Math.floor(Math.log2(a.length))');
    expect(introSort.complexity.space).toBe('O(log n)');
  });
});
