import { describe, expect, it } from 'vitest';
import { bitTricks } from '@/algorithms/bits/bitTricks';
import { countSetBits } from '@/algorithms/bits/countSetBits';
import { mColouring } from '@/algorithms/graphs/mColouring';
import { jobSequencing } from '@/algorithms/greedy/jobSequencing';
import { cuckooHashing, h1, h2, simulateCuckoo } from '@/algorithms/hashing/cuckooHashing';
import { buildHeap } from '@/algorithms/heaps/buildHeap';
import { intervalMerging } from '@/algorithms/intervals/merge';
import { listMergeSort } from '@/algorithms/linkedList/mergeSortList';
import { stackTwoQueues } from '@/algorithms/stackQueue/stackTwoQueues';
import { chainFrom } from '@/engine/reducers/linked';
import type { Trace } from '@/engine/trace';

/**
 * Defects a reader meets without editing anything.
 *
 * Every page here was wrong on an input it hands out itself — a generated seed, a dropdown
 * option, or a two-element list anyone would try first — and every one of them was green under
 * the whole suite. The pages' own tests ask whether the published answer is right; these ask the
 * questions those tests do not: whether the pointer label sits on the node it names, whether a
 * sentence quotes the comparison the code actually made, whether a legal input is the one that
 * gets animated, and whether a structure's defining property survives a rebuild.
 *
 * Each pin is written to fail on the version before the fix, and the ones that could pass by
 * vacuity (a phrase that no longer appears, a sweep that reaches nothing) assert a count first.
 */

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const panelOf = (state: unknown): Record<string, unknown> =>
  typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};

const lastPanel = (
  snapshot: { auxiliary: Record<string, { state: unknown } | undefined> },
  name: string,
): Record<string, unknown> => panelOf(snapshot.auxiliary[name]?.state);

describe('Merge sort on a list: the tail label', () => {
  /**
   * `tail ▼` is drawn above a node from the first frame, and the page relinks every node in the
   * list. Left where it started it labelled whichever node happened to be last in input order —
   * on [2, 1] that is the node holding 1, which the sort moves to the front, so the closing
   * frame named a node at the head of a sorted row as its end. Two sibling pages maintain it;
   * this one never touched it.
   */
  const endsOnTheLastNode = (values: number[]): void => {
    const trace = listMergeSort.run({ values });
    const final = trace.snapshots.at(-1) ?? trace.initial;
    const chain = chainFrom(final, final.pointers.head);
    expect(chain.length, `${JSON.stringify(values)} draws every node`).toBe(values.length);
    expect(
      chain.map((id) => Number(final.nodes[id]?.value)),
      `${JSON.stringify(values)} is sorted`,
    ).toEqual([...values].sort((a, b) => a - b));
    expect(final.pointers.tail, `tail labels the end of ${JSON.stringify(values)}`).toBe(
      chain[chain.length - 1],
    );
  };

  it('labels the end of the sorted list, not the end of the input order', () => {
    endsOnTheLastNode([2, 1]);
    endsOnTheLastNode([3, 1, 2]);
    endsOnTheLastNode([9, 4, 7, 1, 8, 2]);
  });

  it('labels the end on the seeds the page hands out', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const input = listMergeSort.generateInput(seed);
      const trace = listMergeSort.run(input);
      const final = trace.snapshots.at(-1) ?? trace.initial;
      const chain = chainFrom(final, final.pointers.head);
      expect(final.pointers.tail, `seed ${String(seed)}`).toBe(chain[chain.length - 1]);
    }
  });
});

describe('Stack from two queues: the dearest pop', () => {
  /**
   * The panel reports the costliest pop as "moved at height H". Every pop on this page moves
   * its height minus one, which is the law the page exists to demonstrate, so H = 0 is not a
   * height this page can reach: a pop on an empty stack reports 'empty' and is never recorded.
   * The reduce was seeded with a synthetic {height: 0, moved: 0} and compared with a strict `>`,
   * so a run whose every pop happened at height 1 — moving nothing — published the seed.
   */
  const dearest = (ops: string): string => String(lastPanel(runOps(ops), 'cost')['dearest pop']);

  const runOps = (ops: string) => {
    const trace = stackTwoQueues.run({ ops });
    return trace.snapshots.at(-1) ?? trace.initial;
  };

  it('reports the height the pop actually happened at', () => {
    expect(dearest('push 1, pop')).toBe('0 at height 1');
    expect(dearest('push 1, push 2, pop')).toBe('1 at height 2');
    expect(dearest('pop')).toBe('—');
  });

  it('never publishes a cost that breaks moved = height - 1', () => {
    let seen = 0;
    const check = (ops: string, where: string): void => {
      const shown = dearest(ops);
      if (shown === '—') return;
      const parsed = /^(\d+) at height (\d+)$/.exec(shown);
      expect(parsed, `${where}: "${shown}"`).not.toBeNull();
      const moved = Number(parsed?.[1]);
      const height = Number(parsed?.[2]);
      expect(height, `${where} pops at height 1 or more`).toBeGreaterThanOrEqual(1);
      expect(moved, `${where} moved its height minus one`).toBe(height - 1);
      seen++;
    };
    check('push 1, pop', 'one pop at height 1');
    check('push 1, pop, push 2, pop', 'two pops, both at height 1');
    for (let seed = 1; seed <= 20; seed++) {
      const input = stackTwoQueues.generateInput(seed);
      check(input.ops, `seed ${String(seed)}`);
    }
    expect(seen, 'the sweep reached runs with a pop in them').toBeGreaterThan(10);
  });
});

describe('Build min-heap: the empty range', () => {
  /**
   * `firstInternal = floor(n / 2) - 1` is -1 at n = 1, and it was interpolated straight into the
   * narration: "Sift down each internal node from index -1 back to 0" names an index that does
   * not exist and reads as a range running forwards, when the loop in fact runs zero times.
   */
  it('does not name index -1 at the smallest size', () => {
    const said = messages(buildHeap.run({ values: [7] }));
    expect(said.length, 'the page still narrates a single node').toBeGreaterThan(0);
    expect(said.join(' ')).not.toMatch(/index -\d/);
    expect(said[0]).toMatch(/no internal node/);
  });

  it('still names the real range at larger sizes', () => {
    const said = messages(buildHeap.run({ values: [5, 9, 2, 7] })).join(' ');
    expect(said).toMatch(/from index 1 back to 0/);
  });
});

describe('Backtracking m-colouring: a graph the page cannot animate', () => {
  /**
   * K5 with two unconstrained nodes among it is 7 nodes and 4 colours — inside the page's own
   * declared size, accepted by `validateInput` — and proving it has no 4-colouring takes about
   * 3,600 placements. The trace ran past the engine's 20,000-event ceiling and threw, so the
   * reader got "this input is too large to animate: try a smaller one" on an input already
   * smaller than the page's maximum. Past a budget the search now runs on unrecorded, so the
   * answer is still the search's own.
   */
  const k5plus2 = {
    colours: 4,
    graph: {
      directed: false,
      weighted: false,
      nodes: ['a', 'b', 'c', 'loose1', 'loose2', 'd', 'e'].map((id) => ({ id })),
      edges: [
        ['a', 'b'],
        ['a', 'c'],
        ['a', 'd'],
        ['a', 'e'],
        ['b', 'c'],
        ['b', 'd'],
        ['b', 'e'],
        ['c', 'd'],
        ['c', 'e'],
        ['d', 'e'],
      ].map(([from, to]) => ({ from: String(from), to: String(to) })),
    },
  };

  /** Brute force over every assignment: the question is small enough to settle outright. */
  const colourable = (
    nodes: readonly string[],
    edges: readonly { from: string; to: string }[],
    m: number,
  ): boolean => {
    const paint = new Map<string, number>();
    const walk = (i: number): boolean => {
      const id = nodes[i];
      if (id === undefined) return true;
      for (let c = 0; c < m; c++) {
        const clash = edges.some(
          (e) =>
            (e.from === id && paint.get(e.to) === c) || (e.to === id && paint.get(e.from) === c),
        );
        if (clash) continue;
        paint.set(id, c);
        if (walk(i + 1)) return true;
        paint.delete(id);
      }
      return false;
    };
    return walk(0);
  };

  it('answers instead of throwing, and answers correctly', () => {
    const trace = mColouring.run(k5plus2);
    expect(
      colourable(
        k5plus2.graph.nodes.map((n) => n.id),
        k5plus2.graph.edges,
        4,
      ),
      'K5 needs five colours',
    ).toBe(false);
    expect(messages(trace).at(-1)).toMatch(/No colouring exists with 4 colours/);
    expect(trace.events.length, 'and does it in a watchable number of steps').toBeLessThan(1400);
  });

  it('keeps every trace it hands out inside the engine ceiling', () => {
    for (let seed = 0; seed < 120; seed++) {
      const input = mColouring.generateInput(seed);
      const trace = mColouring.run(input);
      expect(trace.events.length, `seed ${String(seed)}`).toBeLessThan(1400);
      const verdict = messages(trace).at(-1) ?? '';
      const nodes = input.graph.nodes.map((n) => n.id);
      const edges = input.graph.edges.map((e) => ({ from: e.from, to: e.to }));
      const m = Math.max(1, Math.min(4, Math.round(input.colours)));
      expect(verdict.startsWith('No colouring exists'), `seed ${String(seed)} verdict`).toBe(
        !colourable(nodes, edges, m),
      );
    }
  });
});

describe('Merging intervals: the threshold in the sentence', () => {
  /**
   * `open.end = Math.max(open.end, next.end)` ran before the sentence that interpolated
   * `open.end` twice, so the merge step reported the test as `next.start <= max(open.end,
   * next.end)` — a rule that would merge intervals that do not overlap at all. On the touching
   * case the page's own committed test uses, it read "2 is not past 7" when what makes the
   * merge happen is that 2 is not past 2.
   */
  const stretchClauses = (
    trace: Trace<'grid'>,
  ): { quoted: number; openTo: number; said: string }[] => {
    const out: { quoted: number; openTo: number; said: string }[] = [];
    let openTo = Number.NaN;
    for (const event of trace.events) {
      const said = event.message;
      if (said === undefined) continue;
      const opens = /the open block runs to (\d+)/.exec(said);
      if (opens?.[1] !== undefined) openTo = Number(opens[1]);
      const stretch = /is not past (\d+), so they belong together/.exec(said);
      if (stretch?.[1] !== undefined) out.push({ quoted: Number(stretch[1]), openTo, said });
    }
    return out;
  };

  it('quotes the end the block ran to before the stretch', () => {
    expect(stretchClauses(intervalMerging.run({ starts: [0, 2], ends: [2, 7] }))).toEqual([
      { quoted: 2, openTo: 2, said: expect.stringContaining('2 is not past 2') as unknown },
    ]);
    expect(
      stretchClauses(intervalMerging.run({ starts: [0, 0], ends: [1, 2] })).map((c) => c.quoted),
    ).toEqual([1]);
  });

  it('quotes it on every merge the generated inputs make', () => {
    let seen = 0;
    for (let seed = 0; seed < 40; seed++) {
      for (const clause of stretchClauses(
        intervalMerging.run(intervalMerging.generateInput(seed)),
      )) {
        expect(clause.quoted, `seed ${String(seed)}: ${clause.said}`).toBe(clause.openTo);
        seen++;
      }
    }
    expect(seen, 'the sweep reached merge steps').toBeGreaterThan(20);
  });
});

describe('Job sequencing: what the taken slots are worth', () => {
  /**
   * Jobs are considered richest first, so a slot an arriving job finds taken is held by
   * something worth at least as much — not necessarily more. The page asserted strict
   * superiority in a fixed sentence, and that sentence carries its whole case for the greedy
   * order, so on two jobs paying the same it argued from something false.
   */
  const refusals = (input: { profits: number[]; deadlines: number[] }): string[] =>
    messages(jobSequencing.run(input)).filter((said) => said.includes('cannot run at all'));

  it('claims no more than the order gives it when profits tie', () => {
    expect(refusals({ profits: [1, 1], deadlines: [1, 1] })).toEqual([
      'Every slot up to 1 is already taken by something worth at least as much, so B cannot run at all.',
    ]);
  });

  it('still claims the stronger thing when it is true', () => {
    expect(refusals({ profits: [9, 1], deadlines: [1, 1] })).toEqual([
      'Every slot up to 1 is already taken by something worth more, so B cannot run at all.',
    ]);
  });
});

describe('Cuckoo hashing: one home per key, under one pair of hash functions', () => {
  /**
   * `rebuild()` re-inserted from a snapshot of the key list by calling back into the placement
   * path, so a key that cycled started a nested rebuild which re-inserted the whole list from
   * empty. When control unwound, every key still to come in the outer loop was already home, and
   * `insert` has no already-present check: it wrote a second copy. A key sat in T1 and in T2 at
   * once — the one thing this structure promises cannot happen — and on inputs where no
   * duplicate survived it still perturbed the eviction order enough to cycle again and report
   * one rebuild more than the algorithm needs.
   */
  const clampM = (m: number): number => Math.max(4, Math.min(12, Math.floor(m)));
  const distinct = (keys: readonly number[]): number[] => [...new Set(keys)].slice(0, 12);

  const layoutOf = (trace: Trace<'grid'>): (number | null)[][] =>
    (trace.snapshots.at(-1) ?? trace.initial).cells.map((row) =>
      row.map((cell) => (typeof cell === 'number' ? cell : null)),
    );

  /** Each key once, at one of its own two homes, all explained by a single seed. */
  const storedExactlyOnce = (
    layout: (number | null)[][],
    keysIn: readonly number[],
    mIn: number,
  ): string => {
    const m = clampM(mIn);
    const keys = distinct(keysIn);
    const stored = layout.flat().filter((v): v is number => v !== null);
    if (stored.length !== keys.length) {
      return `${String(stored.length)} occupied slots for ${String(keys.length)} keys`;
    }
    const sorted = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b);
    if (JSON.stringify(sorted(stored)) !== JSON.stringify(sorted(keys))) {
      return `stored ${JSON.stringify(sorted(stored))}, not the keys`;
    }
    const oneSeed = Array.from({ length: 13 }, (_, s) => s).some((s) =>
      keys.every((k) => layout[0]?.[h1(k, s, m)] === k || layout[1]?.[h2(k, s, m)] === k),
    );
    return oneSeed ? '' : 'no single pair of hash functions explains the layout';
  };

  const cases: { keys: number[]; m: number }[] = [
    { keys: [14, 48, 61, 21, 22], m: 4 },
    { keys: [59, 53, 21, 17, 10], m: 4 },
    { keys: [13, 10, 17, 15, 12, 11, 20], m: 4 },
  ];

  it('stores each key exactly once on the inputs that duplicated one', () => {
    for (const input of cases) {
      const layout = layoutOf(cuckooHashing.run(input));
      expect(storedExactlyOnce(layout, input.keys, input.m), JSON.stringify(input)).toBe('');
    }
  });

  it('settles where the reference settles, and counts the rebuilds the same', () => {
    const inputs = [...cases];
    for (let seed = 0; seed < 60; seed++) inputs.push(cuckooHashing.generateInput(seed));
    let rebuilt = 0;
    for (const input of inputs) {
      const reference = simulateCuckoo(distinct(input.keys), clampM(input.m));
      if (!reference.complete) continue;
      const trace = cuckooHashing.run(input);
      const label = JSON.stringify(input);
      expect(layoutOf(trace), label).toEqual(reference.tables);
      const shown = lastPanel(trace.snapshots.at(-1) ?? trace.initial, 'table');
      expect(Number(shown.rebuilds), `${label} rebuild count`).toBe(reference.rehashes);
      expect(storedExactlyOnce(layoutOf(trace), input.keys, input.m), label).toBe('');
      if (reference.rehashes > 0) rebuilt++;
    }
    expect(rebuilt, 'the sweep reached inputs that rebuild').toBeGreaterThan(2);
  });
});

describe('Count set bits: zero', () => {
  /**
   * `countSchema` declares 0 to 255, and zero is the one input that shows the loop's cost is the
   * number of 1s rather than the width of the number: it makes no rounds at all. `run` clamped
   * it up to 1, so the whole page — grid, narration and panel — was about 1 instead, and the
   * trace was byte-identical to the trace for 1.
   */
  it('counts the bits in zero, and is not the page for 1', () => {
    const zero = countSetBits.run({ n: 0 });
    const panel = lastPanel(zero.snapshots.at(-1) ?? zero.initial, 'progress');
    expect(panel['bits set']).toBe(0);
    expect(panel.rounds).toBe(0);
    expect(panel.n).toBe('0 = 00000000');
    expect(messages(zero)[0]).toMatch(/Counting the 1s in 0 \(00000000\)/);
    expect(JSON.stringify(zero.events)).not.toEqual(
      JSON.stringify(countSetBits.run({ n: 1 }).events),
    );
  });

  it('still counts the bits in a number with some', () => {
    const run = countSetBits.run({ n: 156 });
    const panel = lastPanel(run.snapshots.at(-1) ?? run.initial, 'progress');
    expect(panel['bits set']).toBe(4);
    expect(panel.rounds).toBe(4);
  });
});

describe('Bit tricks: a swap with one value', () => {
  /**
   * The values field is shared with the two tricks that are happy with one number, so a swap can
   * legally be asked for with only one. `values[1] ?? 9` invented the second operand: the panel
   * reported "b started as 9" and the grid drew a second row holding 9 on an input that said
   * nothing about 9.
   */
  it('swaps the one value with itself rather than with an invented operand', () => {
    const run = bitTricks.run({ trick: 'swap', values: [5] });
    const panel = lastPanel(run.snapshots.at(-1) ?? run.initial, 'result');
    expect(panel['a started as']).toBe('5 = 00000101');
    expect(panel['b started as']).toBe('5 = 00000101');
    expect(panel['a is now']).toBe('5 = 00000101');
    expect(panel['b is now']).toBe('5 = 00000101');
    expect(messages(run)[0]).toMatch(/Only one number was given/);
    expect(JSON.stringify(run.events)).not.toMatch(/\b9\b/);
  });

  it('still swaps two values when two are given', () => {
    const run = bitTricks.run({ trick: 'swap', values: [5, 9] });
    const panel = lastPanel(run.snapshots.at(-1) ?? run.initial, 'result');
    expect(panel['a is now']).toBe('9 = 00001001');
    expect(panel['b is now']).toBe('5 = 00000101');
  });
});
