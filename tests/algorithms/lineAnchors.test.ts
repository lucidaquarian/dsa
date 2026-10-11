import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { sourceLines } from '@/engine/registry';
import type { Trace } from '@/engine/trace';

/**
 * The line a step highlights, against the sentence that step shows the reader.
 *
 * `lineCoverage.test.ts` asks how much of its own code a page walks, and a catalogue-wide
 * invariant asks whether every `line` points at a real, executable line. Neither can see the
 * defect these pin: a line that is real, executable, walked — and still the wrong one. The panel
 * highlighted `hops = hops + 1` while the sentence said the climb loop had ended; it highlighted
 * the left-endpoint branch while the sentence said a segment had ended; it highlighted
 * `return false` while the sentence announced two words were anagrams. The reader is told one
 * thing and shown another, and every check in the repository passed.
 *
 * An audit found 24 of these. 23 were real; the 24th described a version of `bidirectional-bfs`
 * that no longer exists, having been rewritten in the accuracy pass before this one.
 *
 * Each row names a step by a phrase of its narration and the line it must point at. Three things
 * about the shape, each of which a first draft got wrong:
 *
 * - It asserts that EVERY matching step sits on that line, not that exactly one does. These
 *   sentences fire once per find, per pop, per right-endpoint event — `spfa` emits 17 of them at
 *   seed 1 — and all of them come from the one call site, so a revert moves them together.
 * - It requires at least one match, so a phrase that matches nothing cannot pass by vacuity.
 * - The seeds are per row and measured, not assumed. Seed 4 of `list-palindrome` is a palindrome
 *   and never takes the early exit; seed 1 of `queue-two-stacks` enqueues ten times and never
 *   dequeues. A row pinned at a seed that does not reach its step is a test that passes for the
 *   wrong reason.
 */

interface Anchor {
  page: string;
  /** A substring of the step's sentence, free of seed-dependent values. */
  phrase: string;
  /** The displayed-source line every matching step must point at. */
  line: number;
  /** That line's text, so a renumbered listing fails loudly rather than silently. */
  text: string;
  /** Seeds that actually reach the step. Defaults to all three. */
  seeds?: number[];
  why: string;
}

const SEEDS = [1, 4, 9];

function run(page: string, seed: number): Trace {
  const meta = registry.byId(page);
  if (!meta) throw new Error(`no algorithm ${page}`);
  return meta.run(meta.generateInput(seed));
}

function lineOf(event: unknown): number | null {
  const line: unknown = Reflect.get(event as object, 'line');
  return typeof line === 'number' ? line : null;
}

function saying(trace: Trace, phrase: string): (number | null)[] {
  return trace.events
    .filter((event) => {
      const message: unknown = Reflect.get(event, 'message');
      return typeof message === 'string' && message.includes(phrase);
    })
    .map(lineOf);
}

function textAt(page: string, line: number): string {
  const meta = registry.byId(page);
  if (!meta) throw new Error(`no algorithm ${page}`);
  return (sourceLines(meta.source.ts)[line - 1] ?? '').trim();
}

const ANCHORS: Anchor[] = [
  {
    page: 'amortized-union-find',
    phrase: 'is its own parent, so it is the root',
    line: 4,
    text: 'while (parent[root] !== root) {     // walk up, counting the hops',
    why: 'the sentence is the climb loop having ended, which is that test failing',
  },
  {
    page: 'growth-rates',
    phrase: 'the whole reason for caring which order an algorithm is',
    line: 9,
    text: 'return cells;',
    why: 'a verdict over the finished table belongs on the line that hands it back',
  },
  {
    page: 'range-tree',
    phrase: 'The tree answers the x half by structure alone',
    line: 11,
    text: 'function query(node: Node, w: Rect, out: Point[]): void {',
    why: 'the sentence describes how the query works, not one of its steps',
  },
  {
    page: 'segment-intersection',
    phrase: 'once the segment between them has gone',
    line: 12,
    text: 'check(above(status, e.segment), below(status, e.segment));',
    why: 'one helper hard-coded line 9 for five call sites in three branches',
  },
  {
    page: 'hungarian',
    phrase: 'off every uncovered cell and add it back where two lines crossed',
    line: 18,
    text: 'if (!rows.has(i) && !cols.has(j)) a[i][j] -= d;',
    why: 'the subtract-and-add-back step, not the cover that preceded it',
  },
  {
    page: 'min-cut',
    phrase: 'is on its own side to begin with',
    line: 3,
    text: 'const side = new Set<Node>([s]), queue = [s];',
    why: 'the sentence is about the side the source starts on',
  },
  {
    page: 'spfa',
    phrase: 'off the queue; its distance is',
    line: 7,
    text: 'const u = queue.shift();',
    why: 'the dequeue, not the loop guard above it',
  },
  {
    page: 'k-way-merge',
    phrase: 'Every value was moved once and cost one heap operation of',
    line: 11,
    text: 'return out;',
    why: 'the closing total belongs on the return, not on the last push',
  },
  {
    page: 'top-k',
    phrase:
      'Its root is the smallest of them, which is what made each decision a single comparison',
    line: 12,
    text: 'return heap.values;',
    why: 'the sentence announces the result the return produces',
  },
  {
    page: 'list-palindrome',
    phrase: 'There is no need to check the rest',
    line: 10,
    text: 'if (front.value !== back.value) return false;',
    seeds: [1, 9],
    why: 'the branch that short-circuits; the old line was the return a failing run never reaches',
  },
  {
    page: 'min-stack',
    phrase: 'the answer was worked out when that value was pushed',
    line: 14,
    text: 'return this.top(this.minima);             // no scan, ever',
    seeds: [4],
    why: 'the statement that reads the top of the second stack and produces the answer',
  },
  {
    page: 'postfix-eval',
    phrase: 'One value is left, and that is the answer',
    line: 12,
    text: 'return stack.pop();',
    why: 'one value left is what the return takes',
  },
  {
    page: 'queue-two-stacks',
    phrase: 'straight off the top of the outbox',
    line: 12,
    text: 'return this.outbox.pop();',
    seeds: [4, 9],
    why: 'the pop off the outbox, not the refill test above it',
  },
  {
    page: 'aho-corasick',
    phrase: 'no step on this character was found along it',
    line: 15,
    text: 'n.next[c].fail = f.next[c] ?? root;',
    seeds: [1, 4],
    why: 'the deeper nodes get their link from the ?? root fallback; depth 1 keeps the seeding loop',
  },
  {
    page: 'anagram-check',
    phrase: 'Every difference is zero',
    line: 9,
    text: 'return true;',
    seeds: [9],
    why: 'a positive verdict belongs on return true, not on the early return false',
  },
  {
    page: 'b-plus-tree',
    phrase: 'is at or above the last separator',
    line: 6,
    text: 'node = node.children[childIndex(node, key)];',
    why: 'the descent the sentence describes',
  },
  {
    page: 'red-black-tree',
    phrase: 'is out.',
    line: 32,
    text: 'return root;',
    why: "remove's own exit, not insert's",
  },
  {
    page: 'threaded-binary-tree',
    phrase: 'node deep, the deepest it has been is 1.',
    line: 25,
    text: 'while (node !== null) { stack.push(node); node = node.left; }',
    why: 'the descent that establishes the depth the sentence reports',
  },
  {
    page: 'two-three-four-tree',
    phrase: 'had no parent to rise into, so it becomes a new root on a new level',
    line: 17,
    text: 'tree.root = new Node([median], [node, right]);',
    why: 'the line that makes the new root the sentence announces',
  },
  {
    page: 'two-three-tree',
    phrase: 'The tree is now 2 levels tall',
    line: 17,
    text: 'tree.root = new Node([median], [node, right]);',
    why: 'the line that makes the new root the sentence announces',
  },
  {
    page: 'van-emde-boas-tree',
    phrase: 'reads until the heat death of the sun',
    line: 9,
    text: 'return next * v.sqrtU + v.cluster[next].min;',
    why: 'the return that produced this answer, of the three in the listing',
  },
];

describe('a step points at the line its sentence is about', () => {
  it.each(ANCHORS)('$page — $why', ({ page, phrase, line, text, seeds }) => {
    expect(textAt(page, line), `${page} line ${String(line)} moved`).toBe(text);
    for (const seed of seeds ?? SEEDS) {
      const found = saying(run(page, seed), phrase);
      expect(
        found.length,
        `${page} seed ${String(seed)}: nothing says "${phrase}"`,
      ).toBeGreaterThan(0);
      expect([...new Set(found)], `${page} seed ${String(seed)}`).toEqual([line]);
    }
  });

  it('covers every page the audit found, less the one it was wrong about', () => {
    // 23 confirmed, of which two are pinned below by shape rather than by phrase.
    expect(new Set(ANCHORS.map((a) => a.page)).size).toBe(21);
  });
});

/**
 * Three pages whose fix cannot be stated as one phrase on one line.
 */
describe('the fixes that are about more than a line number', () => {
  /**
   * The reuse step names the child it is reusing, and which line that is depends on the child:
   * displayed line 4 is `const left = ...`, line 5 is `const right = ...`. The page pointed both
   * at 4, so half the reuse steps highlighted the sibling of the child they described.
   */
  it('persistent-segment-tree: a reused left child is line 4, a right child line 5', () => {
    for (const seed of SEEDS) {
      const found = saying(run('persistent-segment-tree', seed), 'other child is version');
      expect(found.length, `seed ${String(seed)}`).toBeGreaterThan(1);
      expect(new Set(found.filter((l) => l !== 4 && l !== 5)), `seed ${String(seed)}`).toEqual(
        new Set(),
      );
      // Both must occur. Pointing every reuse step at 4, as the page did, fails here.
      expect(found, `seed ${String(seed)} left`).toContain(4);
      expect(found, `seed ${String(seed)} right`).toContain(5);
    }
    expect(textAt('persistent-segment-tree', 4)).toContain('const left');
    expect(textAt('persistent-segment-tree', 5)).toContain('const right');
  });

  /**
   * Nothing was renumbered here — the steps were emitted out of order. Pushing onto an empty
   * deque, the page set `front` before announcing "the deque was empty, so it is also the rear",
   * so the reader was shown line 7, `if (this.front) ...`, with `front` already visibly set: a
   * test the previous step had just falsified on screen.
   */
  it('deque-operations: pushing onto an empty deque runs 6, 7, 8 in that order', () => {
    const trace = run('deque-operations', 9);
    const at = trace.events.findIndex((event) => {
      const message: unknown = Reflect.get(event, 'message');
      return typeof message === 'string' && message.includes('was empty, so it is also the rear');
    });
    expect(at, 'seed 9 pushes onto an empty deque').toBeGreaterThan(0);
    expect(lineOf(trace.events[at]), 'the empty-deque step').toBe(7);
    expect(lineOf(trace.events[at - 1]), 'the step before it').toBe(6);
    const after = trace.events
      .slice(at + 1)
      .map(lineOf)
      .find((l) => l !== null);
    expect(after, 'the step after it').toBe(8);
  });

  /**
   * Three returns in the listing, and the page pointed every answer at the third. Which one
   * produced the answer depends on the query, so the three branches need three inputs: the
   * default seeds only ever reach the cross-cluster case.
   */
  it('van-emde-boas-tree: each answer sits on the return that produced it', () => {
    const meta = registry.byId('van-emde-boas-tree');
    if (!meta) throw new Error('no van-emde-boas-tree');
    const base = meta.generateInput(1) as Record<string, unknown>;
    const answer = (query: number): number | null => {
      const trace = meta.run({ ...base, members: [1, 2, 3, 9], query });
      const last = [...trace.events].reverse().find((event) => {
        const message: unknown = Reflect.get(event, 'message');
        return (
          typeof message === 'string' &&
          (message.includes('No successor') || message.includes('Successor of'))
        );
      });
      return last === undefined ? null : lineOf(last);
    };
    // 10 is past the last member, so the summary reports nothing above it.
    expect(answer(10), 'no successor').toBe(8);
    // 2 is in the same cluster as 1, so the recursive call answers.
    expect(answer(1), 'successor in the same cluster').toBe(5);
    // 9 is in a later cluster, so the answer is that cluster's minimum.
    expect(answer(3), 'successor in a later cluster').toBe(9);
    expect(textAt('van-emde-boas-tree', 8)).toContain('return NONE');
    expect(textAt('van-emde-boas-tree', 5)).toContain('successor(v.cluster[c], i)');
    expect(textAt('van-emde-boas-tree', 9)).toContain('v.cluster[next].min');
  });
});
