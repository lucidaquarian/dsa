import { describe, expect, it } from 'vitest';
import { kWayMerge } from '@/algorithms/heaps/kWayMerge';
import { medianStream } from '@/algorithms/heaps/medianStream';
import { topK } from '@/algorithms/heaps/topK';
import type { CompositeSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'composite'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : {};
};

const list = (trace: Trace<'composite'>, name: string): number[] => {
  const state = last(trace).auxiliary[name]?.state;
  return Array.isArray(state) ? (state as number[]) : [];
};

/** The values in a named array panel, in heap order. */
const cells = (trace: Trace<'composite'>, name: string): number[] => {
  const state = last(trace).panels.find((p) => p.name === name)?.state as
    { elements?: { value: number }[] } | undefined;
  return (state?.elements ?? []).map((e) => e.value);
};

describe('Top k with a heap', () => {
  /** Sorting the whole thing: the definition the heap is avoiding. */
  const bruteTopK = (values: readonly number[], k: number): number[] =>
    [...values].sort((a, b) => b - a).slice(0, k);

  it('keeps exactly the k largest, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = topK.generateInput(seed);
      const kept = cells(topK.run(input), 'heap').sort((a, b) => b - a);
      expect(kept, `seed ${seed}`).toEqual(bruteTopK(input.values, input.k));
    }
  });

  it('never lets the heap grow past k', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = topK.generateInput(seed);
      const trace = topK.run(input);
      for (const snapshot of trace.snapshots) {
        const heap = snapshot.panels.find((p) => p.name === 'heap')?.state as
          { elements?: unknown[] } | undefined;
        expect((heap?.elements ?? []).length, `seed ${seed}`).toBeLessThanOrEqual(input.k);
      }
    }
  });

  /** Every value is either kept, evicted later, or dropped on arrival. Nothing else happens. */
  it('accounts for every value that arrived', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = topK.generateInput(seed);
      const work = panel(topK.run(input), 'work');
      expect(Number(work.inserted) + Number(work['dropped at once']), `seed ${seed}`).toBe(
        input.values.length,
      );
      expect(Number(work.inserted) - Number(work.evicted), `seed ${seed}`).toBe(
        Math.min(input.k, input.values.length),
      );
    }
  });

  it('copes with k equal to the length, and with duplicates', () => {
    expect(cells(topK.run({ values: [3, 1, 2], k: 3 }), 'heap').sort((a, b) => a - b)).toEqual([
      1, 2, 3,
    ]);
    expect(cells(topK.run({ values: [5, 5, 5, 1], k: 2 }), 'heap')).toEqual([5, 5]);
  });
});

describe('K-way merge with a heap', () => {
  it('produces the sorted concatenation, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = kWayMerge.generateInput(seed);
      expect(list(kWayMerge.run(input), 'merged'), `seed ${seed}`).toEqual(
        input.lists.flat().sort((a, b) => a - b),
      );
    }
  });

  it('costs fewer comparisons than scanning every front would', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const work = panel(kWayMerge.run(kWayMerge.generateInput(seed)), 'work');
      expect(Number(work.comparisons), `seed ${seed}`).toBeLessThan(
        Number(work['a flat scan would cost']),
      );
    }
  });

  it('never holds more than one entry per list', () => {
    const input = kWayMerge.generateInput(3);
    const trace = kWayMerge.run(input);
    for (const snapshot of trace.snapshots) {
      const heap = snapshot.panels.find((p) => p.name === 'heap')?.state as
        { elements?: unknown[] } | undefined;
      expect((heap?.elements ?? []).length).toBeLessThanOrEqual(input.lists.length);
    }
  });

  /**
   * A size bound cannot see a panel that fails to shrink: the heap only loses entries as the
   * lists run out, right at the end, so it never exceeds k even when the shrink is missing. The
   * contents are what the frame is claiming, so the contents are what to check.
   */
  it('empties the heap panel by the end, since the merge drains it', () => {
    for (let seed = 1; seed <= 8; seed++) {
      expect(cells(kWayMerge.run(kWayMerge.generateInput(seed)), 'heap'), `seed ${seed}`).toEqual(
        [],
      );
    }
  });

  it('handles an empty list and a single list', () => {
    expect(list(kWayMerge.run({ lists: [[1, 4], [], [2, 3]] }), 'merged')).toEqual([1, 2, 3, 4]);
    expect(list(kWayMerge.run({ lists: [[5, 6, 7]] }), 'merged')).toEqual([5, 6, 7]);
    expect(list(kWayMerge.run({ lists: [[], []] }), 'merged')).toEqual([]);
  });
});

describe('Median of a stream', () => {
  /** Re-sorting the whole prefix each time: the O(n) definition the heaps are avoiding. */
  function bruteMedians(values: readonly number[]): number[] {
    const seen: number[] = [];
    return values.map((v) => {
      seen.push(v);
      const sorted = [...seen].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 1
        ? (sorted[mid] ?? 0)
        : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
    });
  }

  it('agrees with re-sorting the whole prefix, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = medianStream.generateInput(seed);
      expect(list(medianStream.run(input), 'medians'), `seed ${seed}`).toEqual(
        bruteMedians(input.values),
      );
    }
  });

  /**
   * The invariant the method rests on, checked wherever it is actually claimed: on the frames
   * that report a median. Between an insert and its rebalance the halves are deliberately out
   * of step by two, and the page shows that step rather than hiding it, so asserting the
   * balance on every frame would be asserting something the page never says.
   */
  it('has the halves balanced on every frame that reports a median', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = medianStream.run(medianStream.generateInput(seed));
      let reporting = 0;
      trace.snapshots.forEach((snapshot, i) => {
        const message = trace.events[i]?.message;
        if (typeof message !== 'string' || !message.includes('median is')) return;
        reporting++;
        const size = (name: string): number => {
          const state = snapshot.panels.find((p) => p.name === name)?.state as
            { elements?: unknown[] } | undefined;
          return (state?.elements ?? []).length;
        };
        const gap = size('low') - size('high');
        expect(gap, `seed ${seed} frame ${String(i)}`).toBeGreaterThanOrEqual(0);
        expect(gap, `seed ${seed} frame ${String(i)}`).toBeLessThanOrEqual(1);
      });
      expect(reporting, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('every value in the lower half is at most every value in the upper half', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = medianStream.run(medianStream.generateInput(seed));
      const lower = cells(trace, 'low');
      const upper = cells(trace, 'high');
      if (lower.length > 0 && upper.length > 0) {
        expect(Math.max(...lower), `seed ${seed}`).toBeLessThanOrEqual(Math.min(...upper));
      }
    }
  });

  /** Every value that arrived is in one half or the other, and none was drawn twice. */
  it('holds exactly the values that arrived, across both halves', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = medianStream.generateInput(seed);
      const trace = medianStream.run(input);
      const held = [...cells(trace, 'low'), ...cells(trace, 'high')].sort((a, b) => a - b);
      expect(held, `seed ${seed}`).toEqual([...input.values].sort((a, b) => a - b));
    }
  });

  it('handles a rising stream, a falling one and duplicates', () => {
    expect(list(medianStream.run({ values: [1, 2, 3, 4] }), 'medians')).toEqual([1, 1.5, 2, 2.5]);
    expect(list(medianStream.run({ values: [4, 3, 2, 1] }), 'medians')).toEqual([4, 3.5, 3, 2.5]);
    expect(list(medianStream.run({ values: [5, 5, 5] }), 'medians')).toEqual([5, 5, 5]);
  });
});

describe('all three pages', () => {
  it('are deterministic', () => {
    const a = topK.generateInput(4);
    expect(topK.run(a)).toEqual(topK.run(a));
    const b = kWayMerge.generateInput(4);
    expect(kWayMerge.run(b)).toEqual(kWayMerge.run(b));
    const c = medianStream.generateInput(4);
    expect(medianStream.run(c)).toEqual(medianStream.run(c));
  });
});

describe('what the merge frame marks at the end', () => {
  /**
   * Every cell is consumed by the time the merge finishes, so all of them are marked rather than
   * whichever was taken last — one mark would single out a value the summary is not about. It
   * also makes the closing picture differ from the opening one, which the engine's own
   * end-state check requires and which this page would otherwise fail: the grid is never
   * emptied and the merged output sits beside the canvas rather than on it.
   */
  it('marks every consumed cell, not whichever was taken last', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = kWayMerge.generateInput(seed);
      const grid = last(kWayMerge.run(input)).panels.find((p) => p.name === 'lists')?.state as
        { highlights?: { cells: [number, number][]; style: string }[] } | undefined;
      const marked = (grid?.highlights ?? []).flatMap((h) => h.cells);
      expect(marked, `seed ${seed}`).toHaveLength(input.lists.flat().length);
    }
  });
});
