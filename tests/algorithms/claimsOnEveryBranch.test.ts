import { describe, expect, it } from 'vitest';
import { bstTraversal } from '@/algorithms/trees/bstTraversal';
import { intervalTree } from '@/algorithms/trees/intervalTree';
import { kdPoints, kdTree, queryPoint, type KdTreeInput } from '@/algorithms/trees/kdTree';
import { mergeSortTree } from '@/algorithms/trees/mergeSortTree';
import { minimaxAlphaBeta } from '@/algorithms/trees/minimaxAlphaBeta';
import { orderStatisticsTree } from '@/algorithms/trees/orderStatisticsTree';
import { sparseTable } from '@/algorithms/trees/sparseTable';
import { twoThreeFourTree } from '@/algorithms/trees/twoThreeFourTree';
import { buildKdTree, coordinate, nodeAt } from '@/algorithms/geometry/kd';
import { PLANE, pointOf, squaredDistance } from '@/algorithms/geometry/spatial';
import { emptyTree, insertKey, nodeIdsOf, nodeOf, unique } from '@/algorithms/trees/multiwayInput';
import type { TraversalOrder } from '@/algorithms/trees/input';
import type { CellRef, Trace, TreeSnapshot } from '@/engine/trace';

/**
 * Nine sentences and figures that were true of the branch the default input happens to take.
 *
 * Every page here computes the right answer, and the tests that already cover them compare those
 * answers against references and pass. What was wrong is a claim written for one case and shown
 * in all of them: a space figure for three of the four traversals the page offers, a side named
 * for a query that is not on the splitting line, a probe count belonging to the whole query
 * rather than the block it was printed beside, a bound credited to the child that did not set
 * it, "something beneath it" at a leaf, "reads the whole tree" for every k, a build's cost in
 * the query's column, and a forbidden node the page says it never holds and then draws twice.
 *
 * The pins assert the relation each sentence claims rather than the sentence: the queue against
 * the height it was said to follow, the side against the child the walk takes, the probe count
 * against the probe events, the bound against a second alpha-beta written from the definition,
 * the leaf set against the links in the final snapshot. Each partition carries a counter asserted
 * above zero, because a sweep that stops reaching the forgotten branch would otherwise go green
 * on the half of the claim that was never in doubt.
 */

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const said = (
  trace: { events: readonly { message?: string; line?: number }[] },
  line: number,
): string[] =>
  trace.events.flatMap((e) => (e.message !== undefined && e.line === line ? [e.message] : []));

const finalTree = (trace: Trace<'tree'>): TreeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

function treeHeight(snap: TreeSnapshot, id: string | null = snap.root): number {
  if (id === null) return 0;
  const node = snap.nodes[id];
  if (node === undefined) return 0;
  return 1 + Math.max(treeHeight(snap, node.left), treeHeight(snap, node.right));
}

describe('Tree traversals: the space the level-order queue takes', () => {
  /**
   * The header declared `space: 'O(h)'` for a page whose `order` field offers level order
   * alongside the three recursive walks. A breadth-first queue holds the widest level, which is
   * ⌈n/2⌉ for a complete tree and 1 for a chain — so h bounds it in neither direction.
   */
  const ORDERS: TraversalOrder[] = ['inorder', 'preorder', 'postorder', 'levelorder'];

  const peakQueue = (trace: Trace<'tree'>): number | null => {
    let peak: number | null = null;
    for (const snap of trace.snapshots) {
      const state = snap.auxiliary.queue?.state;
      if (Array.isArray(state)) peak = Math.max(peak ?? 0, state.length);
    }
    return peak;
  };

  it('holds a queue the height does not bound, in either direction', () => {
    // A perfect tree of seven: height 3, and the bottom level puts four ids in the queue at once.
    const perfect = bstTraversal.run({ values: [50, 25, 75, 12, 37, 62, 87], order: 'levelorder' });
    expect(treeHeight(finalTree(perfect))).toBe(3);
    expect(peakQueue(perfect)).toBeGreaterThan(treeHeight(finalTree(perfect)));

    // Twelve keys, nearly complete: height 4 against a queue of six.
    const wide = bstTraversal.run({
      values: [50, 25, 75, 12, 37, 62, 87, 6, 18, 31, 43, 56],
      order: 'levelorder',
    });
    expect(treeHeight(finalTree(wide))).toBe(4);
    expect(peakQueue(wide)).toBeGreaterThan(treeHeight(finalTree(wide)));

    // And the other way: sorted input is a path, so the queue never holds more than one id while
    // the height is every node. A figure of O(width) would be as wrong as O(h) was.
    const chain = bstTraversal.run({
      values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      order: 'levelorder',
    });
    expect(treeHeight(finalTree(chain))).toBe(12);
    expect(peakQueue(chain)).toBe(1);
  });

  it('declares a space figure that covers the order it is run with', () => {
    let withQueue = 0;
    for (const order of ORDERS) {
      const trace = bstTraversal.run({ values: [50, 25, 75, 12, 37, 62, 87], order });
      if (peakQueue(trace) !== null) withQueue++;
    }
    // One of the four orders holds a queue. If this reaches zero the comparison above is empty.
    expect(withQueue).toBe(1);
    expect(bstTraversal.complexity.space).not.toBe('O(h)');
    expect(bstTraversal.complexity.space).toMatch(/O\(n\)/);
  });
});

describe('k-d tree nearest neighbour: the side it says the walk takes', () => {
  /**
   * The sentence at line 16 had no arm for a query on the splitting line, so a zero gap printed
   * "q lies right of it" — on the panel's own defaults, where q = (2, 9) sits on node k4's x = 2.
   * It also promised "Search that side first" for a side that is null, which the early return
   * above it does not catch: that return fires only when both children are null.
   */
  interface Step {
    gap: number;
    axis: 'x' | 'y';
    nearNull: boolean;
  }

  /** The page's walk, rebuilt from the definition: same child order, same prune test. */
  function walk(input: KdTreeInput): Step[] {
    const points = kdPoints(input);
    const q = queryPoint(input);
    const nodes = buildKdTree(points, PLANE);
    const steps: Step[] = [];
    let best = Number.POSITIVE_INFINITY;
    const visit = (slot: number | null): void => {
      if (slot === null) return;
      const node = nodeAt(nodes, slot);
      const squared = squaredDistance(q, pointOf(points, node.index));
      if (squared < best) best = squared;
      const gap = coordinate(q, node.axis) - node.at;
      const near = gap < 0 ? node.left : node.right;
      const far = gap < 0 ? node.right : node.left;
      if (near === null && far === null) return;
      steps.push({ gap, axis: node.axis, nearNull: near === null });
      visit(near);
      if (far === null) return;
      if (gap * gap < best) visit(far);
    };
    visit(0);
    return steps;
  }

  const DIRECTION = {
    x: { below: 'left of', above: 'right of', tie: 'right-hand' },
    y: { below: 'below', above: 'above', tie: 'upper' },
  } as const;

  it('names the side on the evidence of the gap, over every query the panel allows', () => {
    const seen = { zeroEmpty: 0, zeroFull: 0, gapEmpty: 0, gapFull: 0 };
    for (const points of [6, 10]) {
      for (const arrangement of [1, 2]) {
        for (let qx = 0; qx < PLANE; qx++) {
          for (const qy of [2, 9, 10, 11]) {
            const input = { points, arrangement, qx, qy };
            const label = JSON.stringify(input);
            const steps = walk(input);
            const sentences = said(kdTree.run(input), 16);
            // The reference reaches the same nodes in the same order, or the partition below is
            // lining sentences up against the wrong steps.
            expect(sentences.length, label).toBe(steps.length);
            steps.forEach((step, i) => {
              const sentence = sentences[i] ?? '';
              const where = `${label} step ${String(i)}`;
              const words = DIRECTION[step.axis];
              if (step.gap === 0) {
                expect(sentence, where).toMatch(/q lies exactly on it/);
                expect(sentence, where).not.toMatch(/q lies (left of|right of|below|above) it/);
                // `near = gap < 0 ? left : right` sends a tie to the greater-coordinate child.
                expect(sentence, where).toContain(`a tie goes to the ${words.tie} side`);
              } else {
                const which = step.gap < 0 ? words.below : words.above;
                expect(sentence, where).toContain(`q lies ${which} it`);
                expect(sentence, where).not.toMatch(/exactly on it|a tie goes to/);
              }
              if (step.nearNull) {
                expect(sentence, where).toMatch(/nothing on that side to search/);
                expect(sentence, where).not.toMatch(/Search that side first/);
              } else {
                expect(sentence, where).toMatch(/Search that side first/);
                expect(sentence, where).not.toMatch(/nothing on that side to search/);
              }
              const arm =
                step.gap === 0
                  ? step.nearNull
                    ? 'zeroEmpty'
                    : 'zeroFull'
                  : step.nearNull
                    ? 'gapEmpty'
                    : 'gapFull';
              seen[arm] += 1;
            });
          }
        }
      }
    }
    // All four arms are reached. A tie with an empty near side is the panel's own default input,
    // and it is the pair of conditions that broke two drafts of this fix.
    expect(seen.zeroEmpty).toBeGreaterThan(0);
    expect(seen.zeroFull).toBeGreaterThan(0);
    expect(seen.gapEmpty).toBeGreaterThan(0);
    expect(seen.gapFull).toBeGreaterThan(0);
  });

  it('says it of the input the panel opens with', () => {
    const sentences = said(kdTree.run({ points: 10, arrangement: 1, qx: 2, qy: 9 }), 16);
    const tie = 'x = 2 and the line is at 2, so q lies exactly on it';
    expect(sentences.some((sentence) => sentence.includes(tie))).toBe(true);
    expect(sentences.join(' ')).not.toMatch(/the line is at 2, so q lies right of it/);
  });
});

describe('Merge sort tree: the probes a block spent and the values it never read', () => {
  /**
   * Both closing sentences counted something other than what they named. The suffix arm said the
   * search skipped `len - 1` values, which is the whole block bar one however many it read; the
   * empty arm printed the query-wide `probes` counter as the block's own and called every block
   * "without reading most of it", including blocks of one value that it read in full.
   */
  interface Block {
    len: number;
    read: number;
    closing: string;
  }

  /** Each block's length and the distinct cells its binary search touched, read off the trace. */
  function blocks(input: {
    values: number[];
    from: number;
    to: number;
    threshold: number;
  }): Block[] {
    const trace = mergeSortTree.run(input);
    const out: Block[] = [];
    let open: { len: number; cells: Set<string> } | null = null;
    trace.events.forEach((event, i) => {
      const message = event.message;
      if (message === undefined) return;
      // Located by line rather than by wording: the closing sentence and the probe sentences
      // both talk about values above the threshold, and a block of one reads like a probe.
      const opener = /^(\d+)(?:–(\d+))? lies entirely inside/.exec(message);
      if (event.line === 11 && opener) {
        const lo = Number(opener[1]);
        const hi = opener[2] === undefined ? lo : Number(opener[2]);
        open = { len: hi - lo + 1, cells: new Set<string>() };
        return;
      }
      if (open === null) return;
      if (event.line === 21) {
        const probed: CellRef[] =
          trace.snapshots[i]?.highlights.find((h) => h.style === 'compare')?.cells ?? [];
        for (const [row, col] of probed) open.cells.add(`${String(row)},${String(col)}`);
        return;
      }
      if (event.line === 11) {
        out.push({ len: open.len, read: open.cells.size, closing: message });
        open = null;
      }
    });
    return out;
  }

  const INPUTS = [
    mergeSortTree.generateInput(1),
    mergeSortTree.generateInput(2),
    mergeSortTree.generateInput(3),
    { values: [5, 9, 1, 7, 3, 8, 2, 6], from: 0, to: 7, threshold: 4 },
    { values: [5, 9, 1, 7, 3, 8, 2, 6], from: 2, to: 3, threshold: 99 },
    { values: [4, 8, 2, 9, 1, 7, 3, 6, 5, 10, 12, 11], from: 0, to: 11, threshold: 6 },
  ];

  it('counts only the values the block itself left unread', () => {
    let skipping = 0;
    let exhaustive = 0;
    for (const input of INPUTS) {
      for (const block of blocks(input)) {
        const label = `${JSON.stringify(input)} block ${block.closing}`;
        const unread = block.len - block.read;
        if (unread === 0) {
          exhaustive++;
          expect(block.closing, label).toMatch(/read every value in the block/);
          expect(block.closing, label).not.toMatch(/never read/);
        } else {
          skipping++;
          const named = /(\d+) values? in the block (?:was|were) never read/.exec(block.closing);
          expect(named?.[1], label).toBe(String(unread));
        }
      }
    }
    // Both arms occur, and the exhaustive one is not a single-value arm: seed 1's block 4–5
    // holds two values and the search reads both, so nothing the sentence says may rest on
    // the block being one value wide.
    expect(skipping).toBeGreaterThan(0);
    expect(exhaustive).toBeGreaterThan(0);
  });

  it('attributes to each block the probes that block spent, and the total to the query', () => {
    let singletons = 0;
    for (const input of INPUTS) {
      const found = blocks(input);
      for (const block of found) {
        const label = `${JSON.stringify(input)} block ${block.closing}`;
        const named = /(\d+) probes?/.exec(block.closing);
        expect(named?.[1], label).toBe(String(block.read));
        if (block.len === 1) singletons++;
      }
      // The query-wide figure still belongs to the closing line, and is the sum of the blocks'.
      const summary = said(mergeSortTree.run(input), 13).at(-1) ?? '';
      const total = /and (\d+) probes? altogether/.exec(summary)?.[1];
      expect(total, JSON.stringify(input)).toBe(
        String(found.reduce((sum, block) => sum + block.read, 0)),
      );
      // And every block the query opened was parsed, so the sum above is over all of them.
      expect(/needed (\d+) blocks?/.exec(summary)?.[1], JSON.stringify(input)).toBe(
        String(found.length),
      );
    }
    // Blocks of one value are where "without reading most of it" was false. Seed 1 ships two.
    expect(singletons).toBeGreaterThan(0);
  });
});

describe('Minimax with alpha-beta: the child the bound came from', () => {
  /**
   * `best` keeps an earlier sibling's value when a child fails to improve it, and the sentence
   * read "That child is worth 2, so MIN here is at most -2" — a cause that is not the cause, and
   * a number the child quoted does not support. It fires four times on the generated default.
   */
  interface Sibling {
    value: number;
    best: number;
    maximising: boolean;
  }

  /** Alpha-beta over the same halved leaf row, written from the definition. */
  function reference(leaves: readonly number[]): Sibling[] {
    const steps: Sibling[] = [];
    const visit = (lo: number, hi: number, depth: number, alpha: number, beta: number): number => {
      if (lo === hi) return leaves[lo] ?? 0;
      const maximising = depth % 2 === 0;
      const mid = (lo + hi) >> 1;
      let best = maximising ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
      let a = alpha;
      let b = beta;
      for (const [childLo, childHi] of [
        [lo, mid],
        [mid + 1, hi],
      ] as const) {
        const value = visit(childLo, childHi, depth + 1, a, b);
        if (maximising) {
          best = Math.max(best, value);
          a = Math.max(a, best);
        } else {
          best = Math.min(best, value);
          b = Math.min(b, best);
        }
        steps.push({ value, best, maximising });
        if (a >= b) break;
      }
      return best;
    };
    visit(0, leaves.length - 1, 0, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
    return steps;
  }

  it('credits the bound to the child only when the child set it', () => {
    let improving = 0;
    let holding = 0;
    const vectors: number[][] = [
      [7, 3, 2, 9],
      [5, 5, 1, 1],
      ...Array.from({ length: 12 }, (_, i) => minimaxAlphaBeta.generateInput(i + 1).leaves),
    ];
    for (const leaves of vectors) {
      const trace = minimaxAlphaBeta.run({ leaves });
      const sentences = trace.events.flatMap((e) =>
        e.message !== undefined && (e.line === 16 || e.line === 17)
          ? [{ message: e.message, line: e.line }]
          : [],
      );
      const steps = reference(leaves);
      const label = JSON.stringify(leaves);
      expect(sentences.length, label).toBe(steps.length);
      steps.forEach((step, i) => {
        const sentence = sentences[i]?.message ?? '';
        const where = `${label} step ${String(i)}`;
        const bound = step.maximising ? 'at least' : 'at most';
        expect(sentences[i]?.line, where).toBe(step.maximising ? 16 : 17);
        if (step.value === step.best) {
          improving++;
          // The backreference is the point: the number quoted and the number bounded are one
          // number, so a fix that drops the child's value from the sentence does not pass.
          expect(sentence, where).toMatch(
            new RegExp(`^That child is worth (-?\\d+), so (MAX|MIN) here is ${bound} \\1\\.`),
          );
          expect(sentence, where).not.toMatch(/an earlier child/);
        } else {
          holding++;
          const worse = step.maximising ? 'less than' : 'more than';
          expect(sentence, where).toContain(
            `That child is worth ${String(step.value)}, ${worse} the ${String(step.best)} an ` +
              `earlier child already offered, so`,
          );
          expect(sentence, where).toContain(`here is still ${bound} ${String(step.best)}.`);
          expect(step.maximising ? step.value < step.best : step.value > step.best, where).toBe(
            true,
          );
        }
      });
    }
    // Seed 1 alone holds the bound four times. A leaf row that improved at every step would
    // leave the arm this record is about untested.
    expect(holding).toBeGreaterThan(10);
    expect(improving).toBeGreaterThan(10);
  });
});

describe('Interval tree: what is beneath the node that missed', () => {
  /**
   * The right child is entered on the parent's `lo`, so a leaf can be reached and then miss the
   * point. The page told the reader "something beneath it still might" about a node with no
   * children at all — 19–22 on the generated default.
   */
  it('promises something beneath a node only when the node has children', () => {
    let leaves = 0;
    let internal = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const input = intervalTree.generateInput(seed);
      const trace = intervalTree.run(input);
      const snap = finalTree(trace);
      const childless = new Set(
        Object.values(snap.nodes)
          .filter((node) => node.left === null && node.right === null)
          .map((node) => String(node.value)),
      );
      for (const message of messages(trace)) {
        const miss = /^(\d+–\d+) does not cover/.exec(message);
        if (!miss) continue;
        const label = `seed ${String(seed)}: ${message}`;
        if (childless.has(miss[1] ?? '')) {
          leaves++;
          expect(message, label).toMatch(/it is a leaf, so there is nothing beneath it/);
          expect(message, label).not.toMatch(/something beneath it still might/);
        } else {
          internal++;
          expect(message, label).toMatch(/something beneath it still might/);
          expect(message, label).not.toMatch(/is a leaf/);
        }
      }
    }
    // Both partitions are reached: seed 1 misses at a leaf, seed 2 at an internal node.
    expect(leaves).toBeGreaterThan(0);
    expect(internal).toBeGreaterThan(0);
  });
});

describe('Order-statistics tree: the walk the sizes are compared against', () => {
  /**
   * The page said an unaugmented select "needs an in-order walk, which reads the whole tree". A
   * walk that counts as it goes stops at the k-th key: three nodes of seven at k = 1 on the
   * generated tree. The augmentation's real purchase is that its own cost does not grow with k.
   */

  /** An in-order walk that stops at the k-th key, counting the nodes it touches. */
  function stopEarly(snap: TreeSnapshot, k: number): number {
    let touched = 0;
    let emitted = 0;
    let done = false;
    const visit = (id: string | null): void => {
      if (id === null || done) return;
      const node = snap.nodes[id];
      if (node === undefined) return;
      touched++;
      visit(node.left);
      if (done) return;
      emitted++;
      if (emitted === k) {
        done = true;
        return;
      }
      visit(node.right);
    };
    visit(snap.root);
    return touched;
  }

  const nodesRead = (trace: Trace<'tree'>): number => {
    const state = finalTree(trace).auxiliary.select?.state;
    return typeof state === 'object' && state !== null
      ? Number(Reflect.get(state, 'nodes read'))
      : -1;
  };

  it('does not claim the whole tree for a walk that can stop at the k-th key', () => {
    let short = 0;
    let whole = 0;
    for (const seed of [1, 4, 9, 12]) {
      const base = orderStatisticsTree.generateInput(seed);
      const n = base.values.length;
      const snap = finalTree(orderStatisticsTree.run(base));
      const height = treeHeight(snap);
      for (let k = 1; k <= n; k++) {
        const trace = orderStatisticsTree.run({ ...base, k });
        const label = `seed ${String(seed)} k ${String(k)}`;
        const cost = stopEarly(snap, k);
        if (cost < n) short++;
        else whole++;
        // "a descent whatever k is": the select loop walks one node per level, so its length is
        // bounded by the height and does not grow with k.
        expect(nodesRead(trace), label).toBeLessThanOrEqual(height);
        const intro = messages(trace).find((m) => m.startsWith('Now: which key')) ?? '';
        expect(intro, label).not.toMatch(/which reads the whole tree/);
        expect(intro, label).toMatch(/can mean reading every key in the tree/);
      }
      // The upper bound the sentence keeps is attained: asking for the largest key does walk
      // every node, which is what makes "can mean" the right qualifier rather than "cannot".
      expect(stopEarly(snap, n), `seed ${String(seed)} k = n`).toBe(n);
    }
    // The counter that matters: runs where the early-stopping walk reads less than the tree.
    expect(short).toBeGreaterThan(0);
    expect(whole).toBeGreaterThan(0);
  });
});

describe('Sparse table: the cost in the column it was declared in', () => {
  /**
   * `time.worst` read O(n log n), which is the build. The query is two reads whatever the span,
   * which the page says itself, and every sibling range-query page puts the per-query cost in
   * `time` and the structure in `space`. Both halves of the figure are pinned, because the other
   * reading of the field — the build — would have made `best: 'O(1)'` the wrong entry instead.
   */
  const SPANS: [number, number][] = [
    [0, 0],
    [3, 3],
    [0, 1],
    [2, 5],
    [1, 8],
    [0, 9],
  ];
  const VALUES = [
    [7, 2, 9, 4, 1, 8, 3, 6, 5, 10],
    [3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  ];

  /** Narrated steps of the query phase: the build's listing ends at line 12. */
  function queryEvents(input: { values: number[]; queryFrom: number; queryTo: number }): number {
    return sparseTable
      .run(input)
      .events.filter((e) => e.line !== undefined && e.line >= 15 && e.message !== undefined).length;
  }

  it('answers every span in the same number of steps', () => {
    for (const values of VALUES) {
      const counts = SPANS.map(([queryFrom, queryTo]) =>
        queryEvents({ values, queryFrom, queryTo }),
      );
      const label = JSON.stringify(values);
      // The sweep spans one value and the whole array, so a constant count is not an artefact of
      // having asked one question.
      expect(SPANS[0], label).toEqual([0, 0]);
      expect(SPANS[SPANS.length - 1], label).toEqual([0, values.length - 1]);
      expect(new Set(counts).size, `${label}: ${counts.join(',')}`).toBe(1);
    }
    expect(sparseTable.complexity.time.worst).toBe(sparseTable.complexity.time.best);
    expect(sparseTable.complexity.time.average).toBe(sparseTable.complexity.time.best);
    expect(sparseTable.complexity.space).toBe('O(n log n)');
  });

  it('builds the same cells whatever the values hold', () => {
    // The build is where n log n lives, and it is data-independent: the loop bounds are functions
    // of n alone. That is the fact that rules out reading the time column as the build's.
    for (const n of [7, 10, 12]) {
      const expected = (() => {
        const K = Math.floor(Math.log2(n));
        return (K + 1) * (n + 1) - (Math.pow(2, K + 1) - 1) - n;
      })();
      const shapes = [
        Array.from({ length: n }, (_, i) => i + 1),
        Array.from({ length: n }, (_, i) => n - i),
        Array.from({ length: n }, () => 5),
      ];
      for (const values of shapes) {
        const filled = messages(sparseTable.run({ values, queryFrom: 0, queryTo: n - 1 })).filter(
          (m) => m.startsWith('Cell ('),
        );
        expect(filled.length, `n ${String(n)} ${JSON.stringify(values)}`).toBe(expected);
      }
    }
  });
});

describe('2-3-4 tree: the five-node the page says it never holds', () => {
  /**
   * "which a 2-3-4 tree does not allow even for a moment" was printed after the key had been
   * spliced in and the drawing resynced, so the reader sees the four-key node for that step and
   * for the overflow step after it. The 2-3 page next door already said "temporary".
   */
  it('calls the four-key node temporary, and shows it before splitting it', () => {
    let overflows = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const keys = unique(twoThreeFourTree.generateInput(seed).values);
      const all = messages(twoThreeFourTree.run(twoThreeFourTree.generateInput(seed)));
      all.forEach((message, i) => {
        const full = /four keys, a (.*)5-node/.exec(message);
        if (!full) return;
        overflows++;
        const label = `seed ${String(seed)}: ${message}`;
        expect(message, label).toMatch(/temporary 5-node/);
        expect(message, label).not.toMatch(/even for a moment/);
        // The node is a state the page goes on to narrate, which is what makes "for a moment"
        // false: the very next step names the same four keys as over the limit.
        const listed = /the leaf now holds ([\d, ]+): four keys/.exec(message)?.[1] ?? '';
        expect(listed, label).not.toBe('');
        expect(all[i + 1] ?? '', label).toBe(
          `${listed} is over the limit. Split it, and send its middle key up to the level above.`,
        );
      });

      // And the complement the new wording promises: the split lands inside the insert, so no
      // four-key node is left standing once a key is in. Checked on the structure, not the prose.
      const tree = emptyTree(4, 'btree');
      for (const key of keys) {
        insertKey(tree, key);
        for (const id of nodeIdsOf(tree)) {
          expect(
            nodeOf(tree, id).keys.length,
            `seed ${String(seed)} after ${String(key)}, node ${String(id)}`,
          ).toBeLessThan(4);
        }
      }
    }
    // Seed 1 overflows three times. A key list that never overflowed would leave this untested.
    expect(overflows).toBeGreaterThan(10);
  });
});
