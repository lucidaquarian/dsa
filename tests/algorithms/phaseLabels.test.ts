import { describe, expect, it } from 'vitest';
import { phaseTicks } from '@/components/StepAxis';
import type { Trace } from '@/engine/trace';

import { buildHeap } from '@/algorithms/heaps/buildHeap';
import { kWayMerge } from '@/algorithms/heaps/kWayMerge';
import { daryHeap } from '@/algorithms/heaps/daryHeap';
import { indexedPq } from '@/algorithms/heaps/indexedPq';
import { binomialHeap } from '@/algorithms/heaps/binomialHeap';
import { pairingHeap } from '@/algorithms/heaps/pairingHeap';
import { fibonacciHeap } from '@/algorithms/heaps/fibonacciHeap';
import { partitionEqualSubset } from '@/algorithms/recursion/partition';
import { subsetsEnumeration } from '@/algorithms/enumeration/subsets';
import { permutationsEnumeration } from '@/algorithms/enumeration/permutations';
import { combinationsEnumeration } from '@/algorithms/enumeration/combinations';
import { wordSearch } from '@/algorithms/backtracking/wordSearch';

/**
 * The phase labels of the eleven pages in the heaps-and-backtracking group, pinned.
 *
 * `StepAxis` labels the scrubber from a page's `t.phase(...)` markers, dropping one at step 1
 * where its own left end already is, naming a repeated label once, and thinning a run with more
 * than eight of them down to the eight that fit. The catalogue-wide test in `tests/components`
 * names which pages are labelled and pins the exact labels of five; none of those five is here.
 *
 * So the lists below are the labels themselves, in order, at the standard seeds and at the ends
 * of each page's own schema. The point of writing them out is that a label added, renamed or
 * reordered fails here with the list printed beside the one expected — and that the pages whose
 * label *count* comes from the input say what bounds it: build-heap and the d-ary heap name one
 * level of parents each, which the schema's largest heap caps at four, and partition names one
 * row per value, which it caps at eight.
 *
 * Each label is also at most twelve characters, which is what fits under the slider.
 *
 * Where the ticks vanish it is said so, with the reason: one block is not a structure, and a page
 * whose smallest legal input has only one phase is better off with a plain axis than with a single
 * tick at a position the axis's own left end already marks. A marker that reports the result
 * rather than naming a stretch of work — pairing heap's 'the new root', the enumerations' 'done' —
 * is a plain `t.note` and is drawn nowhere, which is why the lists below stop one short of the
 * notes the pages emit.
 */

const CEILING = 12;

const notesOf = (trace: Trace): string[] =>
  trace.events.flatMap((e) => (e.type === 'note' ? [(e as { text: string }).text] : []));

/** The labels the axis would print, which is the notes minus the opening one and the repeats. */
const labelsOf = (trace: Trace): string[] => phaseTicks(trace).map((tick) => tick.label);

function expectLabels(trace: Trace, expected: string[], where: string): void {
  expect(labelsOf(trace), where).toEqual(expected);
  for (const label of expected) {
    expect(
      label.length,
      `${where}: "${label}" is longer than ${String(CEILING)}`,
    ).toBeLessThanOrEqual(CEILING);
  }
}

const fill = (n: number, f: (i: number) => number): number[] =>
  Array.from({ length: n }, (_, i) => f(i));

describe('Build min-heap: one label per row of parents', () => {
  it('names the row at the step the row starts', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        buildHeap.run(buildHeap.generateInput(seed)),
        ['level 2', 'level 1', 'level 0'],
        `build-heap seed ${String(seed)}`,
      );
    }
    // Fifteen values is the schema's largest, and a complete tree of them has parents on three
    // rows — so the count is bounded by the depth of the tree, not by the number of subtrees.
    for (const values of [fill(15, (i) => 99 - i), fill(15, (i) => i + 1)]) {
      expectLabels(
        buildHeap.run({ values }),
        ['level 2', 'level 1', 'level 0'],
        `build-heap n=15 [${values.join(',')}]`,
      );
    }
  });

  it('leaves the axis plain where there is one row of parents or none', () => {
    // One value is a leaf, so the loop never runs; two or three put every parent on row 0.
    expect(labelsOf(buildHeap.run({ values: [7] }))).toEqual([]);
    expect(labelsOf(buildHeap.run({ values: [7, 3] }))).toEqual([]);
    expect(labelsOf(buildHeap.run({ values: [7, 3, 5] }))).toEqual([]);
    expect(labelsOf(buildHeap.run({ values: [7, 3, 5, 1] }))).toEqual(['level 1', 'level 0']);
  });

  it('puts each tick on the row’s first step, not inside its first subtree', () => {
    const trace = buildHeap.run(buildHeap.generateInput(1));
    const starts = trace.events.flatMap((e, i) =>
      (e.message ?? '').startsWith('Sift down index') ? [i + 1] : [],
    );
    for (const tick of phaseTicks(trace)) {
      // The sift-down step the note hangs off is the step before it.
      expect(starts, `"${tick.label}" at step ${String(tick.at)}`).toContain(tick.at - 1);
    }
  });
});

describe('D-ary heap: one label per level of parents', () => {
  it('names the level', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        daryHeap.run(daryHeap.generateInput(seed)),
        ['level 2', 'level 1', 'level 0'],
        `d-ary seed ${String(seed)}`,
      );
    }
    // d decides the depth, and the depth decides how many labels there are: four at the largest
    // binary heap the schema allows, two at the widest.
    expectLabels(
      daryHeap.run({ values: fill(24, (i) => 99 - i), d: 2 }),
      ['level 3', 'level 2', 'level 1', 'level 0'],
      'd-ary n=24 d=2',
    );
    expectLabels(
      daryHeap.run({ values: fill(24, (i) => 99 - i), d: 5 }),
      ['level 1', 'level 0'],
      'd-ary n=24 d=5',
    );
    expectLabels(
      daryHeap.run({ values: [4, 3, 2, 1], d: 2 }),
      ['level 1', 'level 0'],
      'd-ary min d=2',
    );
  });

  it('leaves the axis plain where every parent is the root', () => {
    // Four values and five children each: index 0 is the only parent, so there is one block.
    expect(labelsOf(daryHeap.run({ values: [4, 3, 2, 1], d: 5 }))).toEqual([]);
  });
});

describe('K-way merge: the size of the heap', () => {
  it('names the size the heap panel is showing', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        kWayMerge.run(kWayMerge.generateInput(seed)),
        ['heap of 4', 'heap of 3', 'heap of 2', 'heap of 1', 'heap empty'],
        `k-way-merge seed ${String(seed)}`,
      );
    }
    // The page takes no input of its own, so the only shapes to check are ones built by hand.
    expectLabels(kWayMerge.run({ lists: [[1, 2, 3]] }), ['heap of 1', 'heap empty'], 'one list');
    expectLabels(
      kWayMerge.run({ lists: [[4], [3], [2], [1]] }),
      ['heap of 4', 'heap of 3', 'heap of 2', 'heap of 1', 'heap empty'],
      'four singletons',
    );
  });
});

describe('Indexed priority queue: the two phases the page is about', () => {
  it('names them at both ends of the schema', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        indexedPq.run(indexedPq.generateInput(seed)),
        ['the index', 'decrease-key'],
        `indexed-pq seed ${String(seed)}`,
      );
    }
    expectLabels(
      indexedPq.run({ keys: [40, 50, 60, 70], lowerId: 3, lowerTo: 1 }),
      ['the index', 'decrease-key'],
      'indexed-pq n=4',
    );
    expectLabels(
      indexedPq.run({ keys: fill(10, (i) => 90 - i * 5), lowerId: 9, lowerTo: 1 }),
      ['the index', 'decrease-key'],
      'indexed-pq n=10',
    );
  });
});

describe('Binomial heap: one label per digit of the addition', () => {
  it('names the order, bounded by the width of the sum', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        binomialHeap.run(binomialHeap.generateInput(seed)),
        ['order 0', 'order 1', 'order 2', 'order 3', 'root scan'],
        `binomial seed ${String(seed)}`,
      );
    }
    expectLabels(
      binomialHeap.run({ a: [10], b: [20] }),
      ['order 0', 'order 1', 'root scan'],
      'binomial 1+1',
    );
    // Eight keys each is the schema's largest: sixteen in all, so the sum has five digits and
    // there are six labels. The ceiling is the width of the sum, which the schema caps at five.
    expectLabels(
      binomialHeap.run({ a: fill(8, (i) => 10 + i), b: fill(8, (i) => 50 + i) }),
      ['order 0', 'order 1', 'order 2', 'order 3', 'order 4', 'root scan'],
      'binomial 8+8',
    );
  });
});

describe('Pairing heap: the two folds', () => {
  it('names them', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        pairingHeap.run(pairingHeap.generateInput(seed)),
        ['first pass', 'second pass'],
        `pairing seed ${String(seed)}`,
      );
    }
    expectLabels(
      pairingHeap.run({ values: [10, 11, 12, 13] }),
      ['first pass', 'second pass'],
      'pairing n=4',
    );
    expectLabels(
      pairingHeap.run({ values: fill(12, (i) => 10 + i) }),
      ['first pass', 'second pass'],
      'pairing n=12 ascending',
    );
  });

  /**
   * A known limit, recorded rather than fixed. Descending keys at the schema maximum make every
   * insert sink the whole heap, so the inserts take 96% of the run and both labels land in its
   * last 3.5% — past the axis's 0.82 flip, where they hang leftward from a few pixels apart and
   * overprint. The labels are right; what is wrong is that they are drawn on top of each other,
   * and a page cannot see its own run length to space them. The axis hides crowded labels below
   * `lg` only, so this is the case that argues for doing it at every width.
   */
  it('crowds both into the last 3.5% at the maximum with descending keys', () => {
    const trace = pairingHeap.run({ values: fill(12, (i) => 21 - i) });
    const ticks = phaseTicks(trace);
    expect(ticks.map((t) => t.label)).toEqual(['first pass', 'second pass']);
    const total = trace.events.length;
    for (const tick of ticks) {
      expect(
        tick.at / total,
        `"${tick.label}" at ${String(tick.at)} of ${String(total)}`,
      ).toBeGreaterThan(0.96);
    }
  });
});

describe('Fibonacci heap: the three stages', () => {
  it('names the stage the work lands in', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expectLabels(
        fibonacciHeap.run(fibonacciHeap.generateInput(seed)),
        ['extract-min', 'consolidate', 'decrease-key'],
        `fibonacci seed ${String(seed)}`,
      );
    }
    expectLabels(
      fibonacciHeap.run({ values: fill(14, (i) => 10 + i) }),
      ['extract-min', 'consolidate', 'decrease-key'],
      'fibonacci n=14 ascending',
    );
    expectLabels(
      fibonacciHeap.run({ values: fill(14, (i) => 99 - i) }),
      ['extract-min', 'consolidate', 'decrease-key'],
      'fibonacci n=14 descending',
    );
    // Four keys consolidate into a forest with nothing deep enough to cut, so there is no
    // decrease-key to label and the axis keeps the two stages that happened.
    expectLabels(
      fibonacciHeap.run({ values: [10, 11, 12, 13] }),
      ['extract-min', 'consolidate'],
      'fibonacci n=4',
    );
  });
});

describe('Partition into equal subsets: one label per row of the table', () => {
  it('names the row the pointer is on', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const trace = partitionEqualSubset.run(partitionEqualSubset.generateInput(seed));
      const labels = labelsOf(trace);
      // The generator hands out five or six values, and an odd total answers the question before
      // any table is built — those runs emit nothing to label.
      if (labels.length === 0) {
        expect(notesOf(trace), `partition seed ${String(seed)}`).toEqual([]);
        continue;
      }
      expect(labels[0], `partition seed ${String(seed)}`).toBe('row 1');
      expect(labels, `partition seed ${String(seed)}`).toEqual(
        labels.map((_, i) => `row ${String(i + 1)}`),
      );
    }
  });

  /**
   * Eight values is the schema's largest, which is nine markers — 'setup' plus a row each — and
   * the opening one is dropped, leaving exactly the eight labels the axis draws before it starts
   * thinning. A ninth row would not blank the page any more, but it would mean the reader sees
   * seven of the rows and not the eighth, so the count is worth knowing.
   */
  it('fills the axis exactly at the largest input the schema allows', () => {
    const trace = partitionEqualSubset.run({ values: fill(8, () => 20) });
    expect(notesOf(trace)).toEqual([
      'setup',
      'row 1',
      'row 2',
      'row 3',
      'row 4',
      'row 5',
      'row 6',
      'row 7',
      'row 8',
    ]);
    expectLabels(
      trace,
      ['row 1', 'row 2', 'row 3', 'row 4', 'row 5', 'row 6', 'row 7', 'row 8'],
      'partition n=8 even',
    );
  });

  it('leaves the axis plain on one value, and on an odd total', () => {
    // One row is one block, so 'setup' plus it is one phase after the opening note is dropped.
    expect(labelsOf(partitionEqualSubset.run({ values: [2] }))).toEqual([]);
    // An odd total returns before the table, so there is nothing to label at all.
    expect(notesOf(partitionEqualSubset.run({ values: [3] }))).toEqual([]);
    expect(notesOf(partitionEqualSubset.run({ values: [20, 20, 20, 20, 20, 20, 20, 19] }))).toEqual(
      [],
    );
  });
});

describe('All subsets: the root’s two branches', () => {
  it('names them at every size the schema allows', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const values = subsetsEnumeration.generateInput(seed).values;
      const first = String(values[0] ?? 0);
      expectLabels(
        subsetsEnumeration.run({ values }),
        [`with ${first}`, `without ${first}`],
        `subsets seed ${String(seed)}`,
      );
    }
    // The root makes one binary decision whatever the size, so the count never moves: one value
    // or four, there are two root branches and the closing note.
    expectLabels(subsetsEnumeration.run({ values: [7] }), ['with 7', 'without 7'], 'subsets n=1');
    expectLabels(
      subsetsEnumeration.run({ values: [1, 2, 3, 4] }),
      ['with 1', 'without 1'],
      'subsets n=4',
    );
  });

  it('emits the branch notes at the root only', () => {
    // The 'without' branch leaves `chosen` empty, so a guard on its length would fire once per
    // level down the right-hand edge of the tree. There are two of them and no more.
    const notes = notesOf(subsetsEnumeration.run({ values: [1, 2, 3, 4] }));
    expect(notes.filter((n) => n.startsWith('with')).length).toBe(2);
  });
});

describe('All arrangements and all combinations: the first pick', () => {
  it('names it once per root branch', () => {
    expectLabels(
      permutationsEnumeration.run({ values: [1, 2] }),
      ['first 1', 'first 2'],
      'permutations n=2',
    );
    expectLabels(
      permutationsEnumeration.run({ values: [1, 2, 3] }),
      ['first 1', 'first 2', 'first 3'],
      'permutations n=3',
    );
    expectLabels(
      combinationsEnumeration.run({ values: [1, 2], k: 1 }),
      ['first 1', 'first 2'],
      'combinations n=2 k=1',
    );
    // n − k + 1 root branches: five at k = 1, which is the most this page can print and three
    // short of the eight the axis labels before it starts thinning.
    expectLabels(
      combinationsEnumeration.run({ values: [1, 2, 3, 4, 5], k: 1 }),
      ['first 1', 'first 2', 'first 3', 'first 4', 'first 5'],
      'combinations n=5 k=1',
    );
    expectLabels(
      combinationsEnumeration.run({ values: [1, 2, 3, 4, 5], k: 3 }),
      ['first 1', 'first 2', 'first 3'],
      'combinations n=5 k=3',
    );
  });

  it('leaves the axis plain where the root branches once', () => {
    // k = n: there is one combination and one root branch, which is not a structure to label.
    expect(labelsOf(combinationsEnumeration.run({ values: [1, 2], k: 2 }))).toEqual([]);
    expect(labelsOf(combinationsEnumeration.run({ values: [1, 2, 3, 4, 5], k: 5 }))).toEqual([]);
  });
});

describe('Word search: the axis stays plain', () => {
  /**
   * The starting cells were labelled and the labels were taken off again. There is one per cell
   * matching the word's first letter, which the schema bounds nowhere: the two string fields
   * accept a ten-by-ten grid of one letter, and a word of that letter followed by another gives a
   * hundred and two notes. A tick set that swings from nothing to a hundred on inputs the schema
   * allows is not a phase structure, so the page emits its opening note and nothing else.
   */
  it('emits one note, whatever the grid', () => {
    const grid = 'OSSOAA/AANASS/NOOSNN/SCRNRO/RSSNAC/ARSACN';
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(labelsOf(wordSearch.run(wordSearch.generateInput(seed)))).toEqual([]);
    }
    for (const word of ['ACORNS', 'AZ', 'A']) {
      expect(labelsOf(wordSearch.run({ grid, word })), word).toEqual([]);
    }
    expect(labelsOf(wordSearch.run({ grid: 'ABC/DEF/GHI', word: 'AB' }))).toEqual([]);
    const allA = fill(10, () => 0)
      .map(() => 'AAAAAAAAAA')
      .join('/');
    expect(labelsOf(wordSearch.run({ grid: allA, word: 'AZ' }))).toEqual([]);
    expect(notesOf(wordSearch.run({ grid, word: 'ACORNS' }))).toEqual(['start']);
  });
});
