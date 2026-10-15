import { describe, expect, it } from 'vitest';
import { buildHeap } from '@/algorithms/heaps/buildHeap';
import { heapExtract } from '@/algorithms/heaps/heapExtract';
import { heapSort } from '@/algorithms/heaps/heapSort';
import { ARRAY_PANEL, TREE_PANEL } from '@/algorithms/heaps/heapView';
import { medianStream } from '@/algorithms/heaps/medianStream';
import { pairingHeap } from '@/algorithms/heaps/pairingHeap';
import { listMergeSort } from '@/algorithms/linkedList/mergeSortList';
import { skipList } from '@/algorithms/linkedList/skipList';
import { createRng } from '@/engine/random';
import { chainFrom } from '@/engine/reducers/linked';
import type {
  ArraySnapshot,
  CompositeSnapshot,
  GraphSnapshot,
  LinkedSnapshot,
  Trace,
  TreeSnapshot,
} from '@/engine/trace';

/**
 * Sentences about the shape of the structure, read where the shape runs out.
 *
 * Every sentence pinned here describes what the page is standing on — how many children the node
 * has, which value the arriving one was measured against, whether there is another lane below,
 * how long the run that was just merged is. Each was written for the middle of a run and left
 * false at its edge: a leaf told it had children at indices past the end of the heap, a value
 * said to be no larger than itself because the half it joined was empty, a flat row claimed over
 * a tree eight rows deep, a drop promised from the bottom lane, a next key blamed where the list
 * had ended, and a merged run reported as `width * 2` nodes when the second run was short.
 *
 * The class is one thing done nine times: a predicate about the structure read off the typical
 * case and printed unconditionally. None of the nine computes a wrong answer, and none of them
 * could be caught by a reference check on the output — the heaps are heaps, the list comes out
 * sorted, the search finds what is there. It is worth a file because the arithmetic that decides
 * these sentences (`2i + 1 < size`, `level > 0`, `right === null`) is already written out beside
 * them in the page's own guards, so a sentence that disagrees with it is a sentence nobody
 * checked against the code three lines below.
 *
 * Each test derives the shape from the panels the reader is looking at — the heap's own array and
 * tree, the drawn forest, the chain the pointers walk — or from the input, and never from the
 * sentence. Where a sentence has branches, every branch is required to occur somewhere in the
 * sweep, so a fix cannot pass by collapsing to one of them.
 */

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

function arrayPanel(s: CompositeSnapshot): ArraySnapshot {
  const p = s.panels.find((x) => x.name === ARRAY_PANEL);
  if (p?.kind !== 'array') throw new Error(`no ${ARRAY_PANEL} array panel`);
  return p.state;
}

function treePanel(s: CompositeSnapshot): TreeSnapshot {
  const p = s.panels.find((x) => x.name === TREE_PANEL);
  if (p?.kind !== 'tree') throw new Error(`no ${TREE_PANEL} tree panel`);
  return p.state;
}

// ---- sift-down: the children the node has ----------------------------------------------------

/** A wording a sift-down sentence can take, and the number of children it claims the node has. */
type Claim = readonly [children: number, shape: RegExp];

function claimedChildren(claims: readonly Claim[], message: string): number | null {
  for (const [children, shape] of claims) if (shape.test(message)) return children;
  return null;
}

/**
 * Every narrated step on `line`, with the children the heap at that step actually has under the
 * node the `i` pointer is on. Index j is a node of the heap iff j is inside it, which is the test
 * the page's own two comparisons are guarded by; `size` says where the heap ends.
 *
 * Returns how many steps were seen per child count, so a caller can require that all three cases
 * were reached rather than trusting a seed to reach them.
 */
function tallySiftDown(
  trace: Trace<'composite'>,
  line: number,
  size: (s: CompositeSnapshot) => number,
  claims: readonly Claim[],
  where: string,
): [number, number, number] {
  const seen: [number, number, number] = [0, 0, 0];
  trace.events.forEach((event, step) => {
    const message = event.message;
    if (event.line !== line || message === undefined) return;
    const snapshot = trace.snapshots[step] ?? trace.initial;
    const i = arrayPanel(snapshot).pointers.i;
    expect(i, `${where}: no i pointer at "${message}"`).not.toBeUndefined();
    if (i === undefined) return;
    const end = size(snapshot);
    const children = (2 * i + 1 < end ? 1 : 0) + (2 * i + 2 < end ? 1 : 0);
    const label = `${where}: index ${i} of ${end} has ${children}: "${message}"`;
    expect(claimedChildren(claims, message), label).toBe(children);
    seen[children === 0 ? 0 : children === 1 ? 1 : 2] += 1;
  });
  return seen;
}

const expectEveryCase = (seen: [number, number, number], where: string): void => {
  expect(seen[0], `${where}: no leaf reached`).toBeGreaterThan(0);
  expect(seen[1], `${where}: no one-child node reached`).toBeGreaterThan(0);
  expect(seen[2], `${where}: no two-child node reached`).toBeGreaterThan(0);
};

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** The heap is the array, which `removeLast` shrinks as values come out. */
const arraySize = (s: CompositeSnapshot): number => arrayPanel(s).elements.length;

describe('Min-heap extract: the children of the index it names', () => {
  /**
   * `Children of index ${i} are at ${l}${r < size ? ` and ${r}` : ''}.` dropped the right child
   * when it was out of range and said nothing about the left, so index 5 of a seven-element heap
   * was announced as having a child at 11 and then compared with nothing at all. Six of the eight
   * sift-downs on the default seed are that case, and the last one of every run says it of a
   * one-element heap. The stop beneath it, "is not larger than its children", said it of the same
   * nodes.
   */
  const CHILDREN: readonly Claim[] = [
    [
      0,
      /^Index \d+ is a leaf: a left child would sit at \d+, past the end of the \d+-element heap/,
    ],
    [1, /^Index \d+ has one child, at \d+: a right child would sit at \d+, past the end/],
    [2, /^Children of index \d+ are at \d+ and \d+\.$/],
  ];
  const STOP: readonly Claim[] = [
    [0, /has no children, so it stays where it is\. Stop\.$/],
    [1, /is not larger than its only child\. Stop\.$/],
    [2, /is not larger than either child\. Stop\.$/],
  ];

  it('counts the children the shrinking heap still has', () => {
    const children: [number, number, number] = [0, 0, 0];
    const stop: [number, number, number] = [0, 0, 0];
    for (const seed of SEEDS) {
      const trace = heapExtract.run(heapExtract.generateInput(seed));
      const where = `heap-extract-min seed ${seed}`;
      tallySiftDown(trace, 8, arraySize, CHILDREN, where).forEach((n, i) => {
        children[i === 0 ? 0 : i === 1 ? 1 : 2] += n;
      });
      tallySiftDown(trace, 12, arraySize, STOP, where).forEach((n, i) => {
        stop[i === 0 ? 0 : i === 1 ? 1 : 2] += n;
      });
    }
    expectEveryCase(children, 'heap-extract-min children');
    expectEveryCase(stop, 'heap-extract-min stop');
  });

  it('puts the children it names at 2i + 1 and 2i + 2', () => {
    const trace = heapExtract.run(heapExtract.generateInput(1));
    let checked = 0;
    trace.events.forEach((event, step) => {
      const message = event.message;
      if (event.line !== 8 || message === undefined) return;
      const snapshot = trace.snapshots[step] ?? trace.initial;
      const i = arrayPanel(snapshot).pointers.i ?? -1;
      const named = [...message.matchAll(/\d+/g)].map((m) => Number(m[0]));
      // The leaf arm names the heap's size third; the other two name the right child.
      expect(named.slice(0, 2), `"${message}"`).toEqual([i, 2 * i + 1]);
      if (!message.includes('is a leaf')) expect(named[2], `"${message}"`).toBe(2 * i + 2);
      checked += 1;
    });
    expect(checked, 'no children sentences read').toBeGreaterThan(5);
  });
});

describe('Build min-heap: the children of the index it names', () => {
  /**
   * "is already the smallest of the three" was printed wherever no child was smaller, including
   * the two leaves and the one-child node the default seed's sift-downs come to rest on. Nothing
   * is removed on this page, so the heap is the whole array throughout.
   */
  const STOP: readonly Claim[] = [
    [0, /^Index \d+ is a leaf, so .* has nowhere further to fall\./],
    [1, /is already no larger than its only child\./],
    [2, /is already no larger than both children\./],
  ];

  it('counts the children the node has', () => {
    const seen: [number, number, number] = [0, 0, 0];
    for (const seed of SEEDS) {
      tallySiftDown(
        buildHeap.run(buildHeap.generateInput(seed)),
        10,
        arraySize,
        STOP,
        `build-heap seed ${seed}`,
      ).forEach((n, i) => {
        seen[i === 0 ? 0 : i === 1 ? 1 : 2] += n;
      });
    }
    // Six values put a one-child node at index 2, which the eight the page hands out do not.
    tallySiftDown(
      buildHeap.run({ values: [5, 9, 3, 8, 1, 4] }),
      10,
      arraySize,
      STOP,
      'build-heap [5, 9, 3, 8, 1, 4]',
    ).forEach((n, i) => {
      seen[i === 0 ? 0 : i === 1 ? 1 : 2] += n;
    });
    expectEveryCase(seen, 'build-heap stop');
  });
});

describe('Heap sort: the children left in the heap', () => {
  /**
   * "is the largest of the three" was never right on the default seed: nine of its eleven stops
   * compared nothing and the other two compared one child. Phase 2 is why the sentence says "in
   * the heap" rather than "no children" — `markSorted` leaves the sorted values in the array, and
   * it is `shrinkTree` that takes them out of the heap, so the tree is what the claim is about.
   */
  const STOP: readonly Claim[] = [
    [0, /^Index \d+ has no children in the heap, so .* stays where it is\. Stop\.$/],
    [1, /is at least as large as its only child\. Stop\.$/],
    [2, /is at least as large as both children\. Stop\.$/],
  ];
  const heapSize = (s: CompositeSnapshot): number => Object.keys(treePanel(s).nodes).length;

  it('counts the children still drawn under the node', () => {
    const seen: [number, number, number] = [0, 0, 0];
    for (const seed of SEEDS) {
      tallySiftDown(
        heapSort.run(heapSort.generateInput(seed)),
        15,
        heapSize,
        STOP,
        `heap-sort seed ${seed}`,
      ).forEach((n, i) => {
        seen[i === 0 ? 0 : i === 1 ? 1 : 2] += n;
      });
    }
    expectEveryCase(seen, 'heap-sort stop');
  });
});

// ---- median of a stream: the top it compared against -----------------------------------------

describe('Median of a stream: the value the arriving one was compared with', () => {
  /**
   * The sentence was built after `low.push(value)`, so it read the top of the lower half back out
   * of a heap the value had already joined. On an empty half that is the value itself, and the
   * first value of every stream goes in through the `low.size === 0` arm, which compares nothing:
   * the page opened with "63 is no larger than 63, the top of the lower half".
   */
  const lowPanel = (s: CompositeSnapshot): number[] => {
    const p = s.panels.find((x) => x.name === 'low');
    if (p?.kind !== 'array') throw new Error('no low array panel');
    return p.state.elements.map((e) => e.value);
  };

  /** Checks every placement sentence against the lower half as it stood before the value landed. */
  const expectPreInsertTop = (values: number[]): { empty: number; compared: number } => {
    const trace = medianStream.run({ values });
    const seen = { empty: 0, compared: 0 };
    let arrived = 0;
    trace.events.forEach((event, step) => {
      const message = event.message;
      if (event.line !== 6 || message === undefined) return;
      const value = values[arrived];
      arrived += 1;
      const before = step === 0 ? [] : lowPanel(trace.snapshots[step - 1] ?? trace.initial);
      const label = `${JSON.stringify(values)}: "${message}"`;
      expect(value, label).not.toBeUndefined();
      if (value === undefined) return;
      if (before.length === 0) {
        seen.empty += 1;
        expect(message, label).toBe(
          `The lower half is empty, so there is nothing to compare ${value} with: ` +
            'it starts that half.',
        );
        return;
      }
      const top = Math.max(...before);
      if (value <= top) {
        seen.compared += 1;
        expect(message, label).toBe(
          `${value} is no larger than ${top}, the top of the lower half, so it belongs in that half.`,
        );
      } else {
        expect(message, label).toBe(
          `${value} is larger than the top of the lower half, so it belongs in the upper one.`,
        );
      }
    });
    expect(arrived, label(values)).toBe(values.length);
    return seen;
  };
  const label = (values: number[]): string => `${JSON.stringify(values)}: one sentence per value`;

  it('names the top the branch was actually decided against', () => {
    const totals = { empty: 0, compared: 0 };
    for (const values of [
      [5, 9],
      [9, 4],
      [1, 1, 1, 1],
      [7, 6, 5, 4, 3, 2],
      [2, 3, 4, 5, 6, 7],
      ...SEEDS.map((seed) => [...medianStream.generateInput(seed).values]),
    ]) {
      const seen = expectPreInsertTop(values);
      totals.empty += seen.empty;
      totals.compared += seen.compared;
    }
    // One empty half per stream, and the comparison the sentence is for still happens.
    expect(totals.empty, 'the empty half is never reached').toBeGreaterThan(10);
    expect(totals.compared, 'nothing is ever compared with a real top').toBeGreaterThan(10);
  });
});

// ---- pairing heap: the row the inserts left ---------------------------------------------------

describe('Pairing heap: the shape the inserts left behind', () => {
  /**
   * "in a single flat row" is true of the input the page generates, which puts the smallest key
   * first so every later insert hangs off the root. It was printed for every other order too: a
   * key arriving smaller than the root takes the old root under it, and whatever was hanging on
   * it, so 155 of 200 permutations the size slider draws leave a tree deeper than one row —
   * 40, 30, 20, 10 leaves a chain three rows deep, narrated as "1 child in a single flat row".
   */
  const forestAt = (trace: Trace<'graph'>): { depth: number; fanout: number; message: string } => {
    const step = trace.events.findIndex(
      (e) => e.message !== undefined && /^\d+ inserts? cost /.test(e.message),
    );
    expect(step, 'no insert-cost sentence').toBeGreaterThanOrEqual(0);
    const snapshot: GraphSnapshot = trace.snapshots[step] ?? trace.initial;
    const kids = new Map<string, string[]>();
    const parent = new Map<string, string>();
    for (const edge of Object.values(snapshot.edges)) {
      kids.set(edge.from, [...(kids.get(edge.from) ?? []), edge.to]);
      parent.set(edge.to, edge.from);
    }
    const roots = Object.keys(snapshot.nodes).filter((id) => !parent.has(id));
    expect(roots.length, 'the insert phase ends on one tree').toBe(1);
    const root = roots[0] ?? '';
    const depth = (id: string): number =>
      Math.max(0, ...(kids.get(id) ?? []).map((kid) => 1 + depth(kid)));
    return {
      depth: depth(root),
      fanout: (kids.get(root) ?? []).length,
      message: trace.events[step]?.message ?? '',
    };
  };

  /** The sentence's claim about the drawing, against the drawing. */
  const expectShape = (values: number[]): boolean => {
    const { depth, fanout, message } = forestAt(pairingHeap.run({ values }));
    const label = `${JSON.stringify(values)} (depth ${depth}, fan-out ${fanout}): "${message}"`;
    expect(/root holding (\d+) child/.exec(message)?.[1], label).toBe(String(fanout));
    const flat = message.includes('in a single flat row');
    expect(flat, label).toBe(depth <= 1);
    if (!flat) {
      expect(/with the deepest node (\d+) levels? below it/.exec(message)?.[1], label).toBe(
        String(depth),
      );
    }
    return flat;
  };

  it('calls the row flat when the row is flat', () => {
    let flat = 0;
    let deep = 0;
    // What the size slider stages for this page: a uniform permutation of the distinct pool,
    // which is how a reader reaches an order the generator never produces.
    const pool = Array.from({ length: 90 }, (_, i) => 10 + i);
    for (let seed = 1; seed <= 200; seed++) {
      if (expectShape(createRng(seed).shuffle(pool).slice(0, 9))) flat += 1;
      else deep += 1;
    }
    expect(deep, 'the sweep never reaches a tree deeper than one row').toBeGreaterThan(100);
    expect(flat, 'the sweep never reaches a flat row').toBeGreaterThan(0);
  });

  it('still calls the generated star a flat row, and the chain a chain', () => {
    for (const seed of SEEDS) {
      const { message } = forestAt(pairingHeap.run(pairingHeap.generateInput(seed)));
      expect(message, `seed ${seed}`).toMatch(/8 children in a single flat row/);
    }
    expect(expectShape([40, 30, 20, 10]), 'four descending keys are not a flat row').toBe(false);
    // The worst order the schema allows: every key demotes the one before it.
    expect(expectShape([99, 98, 97, 96, 95, 94, 93, 92, 10])).toBe(false);
  });
});

// ---- skip list: the lane below, and the key after the last one ------------------------------

const LIST = { keys: [10, 20, 30, 40, 50], heights: [1, 2, 1, 3, 1] };

describe('Skip list: the drop it promises', () => {
  /**
   * Both ways out of a lane ended with "drop a level", and level 0 is the last lane there is: the
   * outer loop stops after it. Every default seed searches for the largest key, so every default
   * run ends "Nothing further along level 0, so there is nothing to compare. Drop a level." with
   * no level below it, and a target in a gap ends the same way through the overshoot arm.
   */
  // Anchored on the key the step sentence opens with: the closing frame uses the word too.
  const laneEnded = (message: string): boolean =>
    message.startsWith('Nothing further along level') || /^\d+ overshoots /.test(message);

  it('promises a drop exactly where one follows', () => {
    const promised = { yes: 0, no: 0 };
    const runs = [
      ...[50, 30, 60, 5, 25, 45].map((target) => ({ ...LIST, target })),
      ...SEEDS.map((seed) => skipList.generateInput(seed)),
    ];
    for (const input of runs) {
      const trace = skipList.run(input);
      const said = messages(trace);
      said.forEach((message, k) => {
        if (!laneEnded(message)) return;
        // A drop is a drop: the page announces each one as it lands on the new lane.
        const dropFollows = said.slice(k + 1).some((later) => later.startsWith('Drop to level'));
        const label = `target ${input.target}: "${message}"`;
        expect(/drop a level/i.test(message), label).toBe(dropFollows);
        promised[dropFollows ? 'yes' : 'no'] += 1;
      });
    }
    expect(promised.yes, 'no lane ended above level 0').toBeGreaterThan(10);
    expect(promised.no, 'no lane ended on level 0').toBeGreaterThan(5);
  });
});

describe('Skip list: the reasons the walk leaves a lane', () => {
  /**
   * The closing frame said "Each drop happens exactly where the next key in the lane overshot the
   * target", which is one of the two breaks in the loop. The other — the lane having no next
   * column — is the only one a default run reaches at all: over seeds 1 to 200 the target is the
   * largest key every time, and every one of those runs leaves all its lanes by running out.
   */
  const closing = (target: number): { said: string; runouts: number; overshoots: number } => {
    const said = messages(skipList.run({ ...LIST, target }));
    return {
      said: said.at(-1) ?? '',
      runouts: said.filter((m) => m.startsWith('Nothing further along level')).length,
      // The step sentence opens with the key that overshot; the closing frame uses the word too.
      overshoots: said.filter((m) => /^\d+ overshoots /.test(m)).length,
    };
  };

  it('names every reason the run in front of the reader used', () => {
    const past = closing(50);
    expect(past.runouts, 'target 50 runs out of lane').toBeGreaterThan(0);
    expect(past.overshoots, 'target 50 overshoots nothing').toBe(0);
    expect(past.said).toMatch(/no next key/);

    const gap = closing(30);
    expect(gap.overshoots, 'target 30 overshoots').toBeGreaterThan(0);
    expect(gap.runouts, 'target 30 runs out of no lane').toBe(0);
    expect(gap.said).toMatch(/overshoots the target/);

    // The frame is still the one about the staircase, not a sentence deleted to pass the above.
    expect(past.said).toMatch(/down and right, never left, never back up/);
    expect(gap.said).toBe(past.said);
  });
});

describe('Skip list: the key after the one the walk stopped on', () => {
  /**
   * "the next key is past ${target}" was printed whenever the target was missing, including when
   * the walk had come to rest on the last column — where there is no next key to be past
   * anything. Searching the panel's own default list for 60 ended on 50 and blamed a key that
   * does not exist.
   */
  const verdict = (target: number): string => {
    const trace = skipList.run({ ...LIST, target });
    const said = trace.events.filter((e) => e.line === 8 && e.message !== undefined);
    expect(said.length, `target ${target}: one closing verdict`).toBe(1);
    return said[0]?.message ?? '';
  };

  it('blames a next key only when there is one', () => {
    for (const target of [60, 99, 5, 25, 45, 1]) {
      // Level 0 holds every key, so the walk ends on the last key at or below the target.
      const at = LIST.keys.filter((key) => key <= target).length;
      const next = LIST.keys[at];
      const said = verdict(target);
      const label = `target ${target}: "${said}"`;
      expect(said, label).toMatch(/is not in the list/);
      if (next === undefined) {
        expect(said, label).toMatch(/no key after it at all/);
        expect(said, label).not.toMatch(/the next key on level 0 is/);
      } else {
        expect(said, label).toContain(`the next key on level 0 is ${next}, past ${target}`);
      }
    }
  });

  it('still reports the keys it does find', () => {
    for (const key of LIST.keys) expect(verdict(key)).toMatch(/Found, after/);
    for (const seed of SEEDS) {
      const input = skipList.generateInput(seed);
      const said = messages(skipList.run(input));
      expect(said.join(' '), `seed ${seed}`).toMatch(/Found, after/);
    }
  });
});

// ---- merge sort on a list: the length of the run it merged -----------------------------------

describe('Merge sort on a list: the length of the run it merged', () => {
  /**
   * "Merged two runs into ${width * 2} nodes in order" is right only when the second run is full.
   * `cut` returns null both when it fills a run and when the list ends inside one, so the last
   * merge of a pass holds anywhere from width + 1 to width * 2 nodes. The eight values the page
   * hands out are a power of two and never show it; three say "4 nodes" over a list of three.
   */
  const expectEveryRunLength = (values: number[]): { exact: number; short: number } => {
    const trace = listMergeSort.run({ values });
    const seen = { exact: 0, short: 0 };
    let width = 0;
    let before = 0;
    trace.events.forEach((event, step) => {
      const message = event.message;
      if (message === undefined) return;
      const snapshot: LinkedSnapshot = trace.snapshots[step] ?? trace.initial;
      const pass = /^Pass \d+: merge neighbouring runs of (\d+) into/.exec(message);
      if (pass) {
        width = Number(pass[1]);
        before = 0;
        return;
      }
      if (!/^Merged |^An odd run/.test(message)) return;
      // Each merged piece is appended to the run of pieces this pass has rebuilt so far, so the
      // chain under `head` grows by exactly the length of the piece just narrated.
      const grew = chainFrom(snapshot, snapshot.pointers.head).length - before;
      before += grew;
      const label = `${JSON.stringify(values)} at width ${width}: "${message}"`;
      const claimed = /^Merged two runs into one sorted run of (\d+) nodes\.$/.exec(message);
      if (!message.startsWith('An odd run')) {
        expect(claimed?.[1], label).toBe(String(grew));
        seen[grew === width * 2 ? 'exact' : 'short'] += 1;
      }
    });
    return seen;
  };

  it('reports the nodes the merged run actually holds', () => {
    const totals = { exact: 0, short: 0 };
    for (const values of [
      [7, 2, 9],
      [5, 3, 8, 1, 9],
      [4, 1, 6, 3, 8, 2],
      [9, 8, 7, 6, 5, 4, 3, 2, 1],
      ...SEEDS.map((seed) => [...listMergeSort.generateInput(seed).values]),
    ]) {
      const seen = expectEveryRunLength(values);
      totals.exact += seen.exact;
      totals.short += seen.short;
    }
    // A short second run is the case the sentence was wrong about; a full one is the case it was
    // right about, and both have to stay reachable or the count has stopped being measured.
    expect(totals.short, 'no merge ever came out short').toBeGreaterThan(3);
    expect(totals.exact, 'no merge ever came out full').toBeGreaterThan(10);
  });

  it('reports them at every size the panel allows', () => {
    for (let size = 2; size <= 12; size++) {
      const values = createRng(size).shuffle(Array.from({ length: size }, (_, i) => i + 1));
      expectEveryRunLength(values);
    }
  });
});
