import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { Forest } from './forest';

const source = `function deleteMin(root: Node): Node | null {
  const kids = root.children;                 // left to right, in the order they were hung on
  if (kids.length === 0) return null;
  const paired: Node[] = [];
  for (let i = 0; i + 1 < kids.length; i += 2) paired.push(merge(kids[i], kids[i + 1]));
  if (kids.length % 2 === 1) paired.push(kids[kids.length - 1]);
  let acc = paired[paired.length - 1];        // second pass, right to left
  for (let i = paired.length - 2; i >= 0; i--) acc = merge(paired[i], acc);
  return acc;
}
function merge(a: Node, b: Node): Node {
  if (a.key <= b.key) { a.children.push(b); return a; }
  b.children.push(a); return b;
}
function insert(root: Node | null, key: number): Node {
  const node = { key, children: [] };
  return root === null ? node : merge(root, node);
}
`;

const L = {
  del: 1,
  kids: 2,
  empty: 3,
  paired: 4,
  pass1: 5,
  odd: 6,
  acc: 7,
  pass2: 8,
  ret: 9,
  mergeFn: 11,
  aWins: 12,
  bWins: 13,
  insert: 15,
  node: 16,
  hang: 17,
};

export interface PairingInput {
  values: number[];
}

/** A pairing heap node: a key and a list of children, each of them a heap in its own right. */
interface PNode {
  id: string;
  key: number;
  kids: PNode[];
}

function mergeNodes(a: PNode, b: PNode): { winner: PNode; loser: PNode } {
  const aFirst = a.key <= b.key;
  const winner = aFirst ? a : b;
  const loser = aFirst ? b : a;
  winner.kids.push(loser);
  return { winner, loser };
}

const cloneNode = (n: PNode): PNode => ({ id: n.id, key: n.key, kids: n.kids.map(cloneNode) });

/** The two-pass fold: pair the children left to right, then fold the results right to left. */
function twoPass(kids: readonly PNode[], count: { merges: number }): PNode | null {
  const paired: PNode[] = [];
  for (let i = 0; i + 1 < kids.length; i += 2) {
    const a = kids[i];
    const b = kids[i + 1];
    if (!a || !b) continue;
    count.merges += 1;
    paired.push(mergeNodes(a, b).winner);
  }
  if (kids.length % 2 === 1) {
    const last = kids[kids.length - 1];
    if (last) paired.push(last);
  }
  let acc = paired[paired.length - 1] ?? null;
  for (let i = paired.length - 2; i >= 0; i--) {
    const here = paired[i];
    if (!here || !acc) continue;
    count.merges += 1;
    acc = mergeNodes(here, acc).winner;
  }
  return acc;
}

/** The obvious alternative: one left-to-right sweep, which leaves the children in a path. */
function onePass(kids: readonly PNode[], count: { merges: number }): PNode | null {
  let acc = kids[0] ?? null;
  for (let i = 1; i < kids.length; i++) {
    const here = kids[i];
    if (!here || !acc) continue;
    count.merges += 1;
    acc = mergeNodes(acc, here).winner;
  }
  return acc;
}

/** Empties a heap one delete-min at a time, counting every comparison the fold makes. */
function drain(
  root: PNode,
  fold: (kids: readonly PNode[], c: { merges: number }) => PNode | null,
): {
  merges: number;
  order: number[];
  deepest: number;
} {
  const count = { merges: 0 };
  const order: number[] = [];
  const depth = (n: PNode): number => 1 + Math.max(0, ...n.kids.map(depth));
  let deepest = 0;
  let at: PNode | null = root;
  while (at !== null) {
    order.push(at.key);
    deepest = Math.max(deepest, depth(at));
    at = fold(at.kids, count);
  }
  return { merges: count.merges, order, deepest };
}

const SIZE = { min: 4, max: 12, default: 9 };

/**
 * The first key is the smallest, so every later insert simply hangs off the root and the heap
 * built by insertion is one flat star — the shape that makes the first delete-min do real work,
 * and the shape a pairing heap actually reaches when a run of inserts precedes the first delete.
 */
export function generatePairingInput(seed: number, size = SIZE.default): PairingInput {
  const rng = createRng(seed);
  const pool = new Set<number>();
  while (pool.size < size) pool.add(rng.int(10, 99));
  const values = [...pool];
  const smallest = Math.min(...values);
  const rest = values.filter((v) => v !== smallest);
  return { values: [smallest, ...rng.shuffle(rest)] };
}

const pairingSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Keys, in the order they are inserted',
      size: SIZE,
      range: [10, 99],
      distinct: true,
    },
  ],
};

/**
 * The two-pass rule is amortised, so at the size a reader can watch the two folds are a coin toss.
 * This is the same experiment at a size where the difference is the whole point, computed from the
 * same two folds the page traces so a change to either one moves the number on screen.
 */
const LONG_KEYS = 120;
const LONG_RUN = ((): { two: number; one: number } => {
  const rng = createRng(LONG_KEYS);
  let root: PNode | null = null;
  for (let i = 0; i < LONG_KEYS; i++) {
    const node: PNode = { id: `l${i}`, key: rng.int(1, 10000), kids: [] };
    root = root === null ? node : mergeNodes(root, node).winner;
  }
  if (root === null) return { two: 0, one: 0 };
  return {
    two: drain(cloneNode(root), twoPass).merges,
    one: drain(cloneNode(root), onePass).merges,
  };
})();

export const pairingHeap = defineAlgorithm({
  id: 'pairing-heap',
  name: 'Pairing heap',
  category: 'heap',
  structure: 'graph',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['mergeable', 'priority-queue', 'self-adjusting', 'amortized'],
  source: { ts: source },
  inputSchema: pairingSchema,
  generateInput: (seed) => generatePairingInput(seed),
  run(input: PairingInput) {
    const values = input.values.length > 0 ? input.values : [42];
    const n = values.length;
    const label = (i: number): string => String(values[i] ?? 0);
    const idOf = (i: number): string => `p${i}`;

    // Build the heap silently once, to learn how deep the two passes will push the drawing.
    const build = (): PNode | null => {
      let root: PNode | null = null;
      values.forEach((key, i) => {
        const node: PNode = { id: idOf(i), key, kids: [] };
        root = root === null ? node : mergeNodes(root, node).winner;
      });
      return root;
    };
    const plan = build();
    const planDepth = (node: PNode | null, d: number): number =>
      node === null ? d : Math.max(d, ...node.kids.map((k) => planDepth(k, d + 1)));
    const afterOne = plan === null ? null : twoPass(cloneNode(plan).kids, { merges: 0 });
    const rows = Math.max(2, planDepth(plan, 0) + 1, planDepth(afterOne, 0) + 1);

    // Insertion order is the column order, and a column never changes: only the row does.
    const f = new Forest([], [], n, rows);

    let root = idOf(0);
    const keyOf = new Map<string, number>();
    values.forEach((v, i) => keyOf.set(idOf(i), v));
    let inserts = 0;
    f.t
      .line(L.insert)
      .say(
        'Inserting into a pairing heap is a merge with a one-node heap, and a merge is one ' +
          'comparison: the larger key becomes a child of the smaller. Nothing is rebalanced, ' +
          `nothing is walked. ${plural(n, 'key')} go in.`,
      );
    f.addRoot(idOf(0), label(0), 0);
    f.mark([root], 'found');
    for (let i = 1; i < n; i++) {
      const id = idOf(i);
      inserts += 1;
      const key = values[i] ?? 0;
      const rootKey = keyOf.get(root) ?? 0;
      if (key < rootKey) {
        f.t
          .line(L.hang)
          .say(
            `${key} is smaller than the root ${rootKey}, so it becomes the root and the whole heap hangs off it.`,
          );
        f.addRoot(id, label(i), i);
        f.attach(id, root);
        root = id;
        f.mark([root], 'found');
      } else {
        f.t
          .line(L.hang)
          .say(
            `${key} is larger than the root ${rootKey}, so it is hung straight on the root. One comparison, no walk.`,
          );
        f.addChild(root, id, label(i), i);
      }
    }
    const children = f.childrenOf(root);
    // The star is what the generated input builds, not what every input builds: a key arriving
    // smaller than the root takes the old root under it with everything already hanging on it, so
    // any order but smallest-first can leave rows below the first. `plan` has the shape the loop
    // above just traced, and the Forest draws a node on the row of its depth.
    const insertDepth = planDepth(plan, 0);
    f.t
      .line(L.kids)
      .say(
        `${plural(inserts, 'insert')} cost ${plural(inserts, 'comparison')} between them, and left the ` +
          (insertDepth <= 1
            ? `root holding ${plural(children.length, 'child', 'children')} in a single flat row. `
            : `root holding ${plural(children.length, 'child', 'children')}, with the deepest node ` +
              `${plural(insertDepth, 'level')} below it: every key that arrived smaller than the ` +
              'root took the old root — and whatever was already hanging on it — underneath. ') +
          'All the work a pairing heap ever does is deferred to the moment the minimum is taken out.',
      )
      .auxiliary('cost', 'map', { inserts, 'root children': children.length });

    // ---- delete-min: the two passes ------------------------------------------------------
    const minKey = keyOf.get(root) ?? 0;
    f.t
      .line(L.del)
      .say(
        `Take out the minimum, ${minKey}. Its children are now ${plural(children.length, 'heap')} with no parent, and they have to become one again.`,
      );
    f.mark([], 'found');
    const orphans = f.deleteRoot(root);
    let compares = 0;

    if (orphans.length === 0) {
      f.t.line(L.empty).say('The root had no children, so the heap is now empty.').note('empty');
      return f.t.finish();
    }

    f.t
      .line(L.pass1)
      .say(
        'First pass, left to right: take the orphans two at a time and merge each pair. This is the ' +
          'half that stops the heap flattening — each pair becomes one tree, deeper by at most one ' +
          'level, and the row is half as long.',
      );
    f.mark([...orphans], 'active');
    /**
     * The two folds are the phases of this page, and they are what the axis is for here: step
     * by step the two look alike — a comparison, then a tree hung off the smaller key — so
     * without a label there is nothing on screen to say which of them is running. The inserts
     * before them need no tick; they are the left end of the axis already.
     *
     * Each note goes on the step after its own mark rather than with the sentence: a note draws
     * nothing, so a tick on the sentence step would scrub to a picture where the row of orphans
     * the pass is about is not yet lit. The note's step carries no sentence of its own and the
     * band walks back to the one above it.
     *
     * A known limit, pinned in `tests/algorithms/phaseLabels.test.ts`: where the two folds fall
     * depends on how much work the inserts did first, and at the schema maximum with descending
     * keys — `values: [21, 20, ..., 10]`, twelve keys — every insert sinks the whole heap, so the
     * run reaches 278 events and all three ticks land in its last 3.5% (97.1%, 98.2%, 99.6%).
     * Past the axis's 0.82 flip they all hang leftward from within a few pixels of one another
     * and overprint. Ascending and shuffled keys at the same size are spread (24%, 45%, 99%).
     * A page cannot see its own run length, so this is the axis's to thin out, not this file's.
     */
    f.t.line(L.pass1).phase('first pass');
    const paired: string[] = [];
    for (let i = 0; i + 1 < orphans.length; i += 2) {
      const a = orphans[i] ?? '';
      const b = orphans[i + 1] ?? '';
      const ka = keyOf.get(a) ?? 0;
      const kb = keyOf.get(b) ?? 0;
      f.t.line(L.pass1).say(`Pair ${paired.length + 1}: ${ka} against ${kb}.`);
      f.mark([a, b], 'compare');
      compares += 1;
      const winner = ka <= kb ? a : b;
      const loser = ka <= kb ? b : a;
      f.t
        .line(ka <= kb ? L.aWins : L.bWins)
        .say(`${keyOf.get(winner) ?? 0} is smaller, so ${keyOf.get(loser) ?? 0} hangs off it.`);
      f.attach(winner, loser);
      paired.push(winner);
      f.mark([], 'compare');
      f.mark([...paired], 'path');
    }
    if (orphans.length % 2 === 1) {
      const last = orphans[orphans.length - 1] ?? '';
      paired.push(last);
      f.t
        .line(L.odd)
        .say(
          `${keyOf.get(last) ?? 0} has no partner, so it goes through the first pass untouched.`,
        );
      f.mark([...paired], 'path');
    }

    f.t
      .line(L.acc)
      .say(
        `The first pass left ${plural(paired.length, 'tree')}. Second pass, right to left: fold them ` +
          'into one, starting from the rightmost. The direction is convenience rather than ' +
          'cleverness — the classic implementation pairs forwards along the sibling list and folds ' +
          'on the way back — and the two directions are mirror images: either one threads the trees ' +
          'onto a path when the keys run against it. What the pairing above bought is a child row ' +
          'half as long, so the next delete-min has half as many trees to fold. The fold compared ' +
          'at the end skips the pairing and sweeps the children in one left-to-right pass, which ' +
          'never shortens the row at all.',
      );
    let acc = paired[paired.length - 1] ?? '';
    f.mark([acc], 'found');
    f.t.line(L.acc).phase('second pass');
    for (let i = paired.length - 2; i >= 0; i--) {
      const here = paired[i] ?? '';
      const ka = keyOf.get(here) ?? 0;
      const kb = keyOf.get(acc) ?? 0;
      f.t.line(L.pass2).say(`Fold ${ka} into the tree headed by ${kb}.`);
      f.mark([here, acc], 'compare');
      compares += 1;
      const winner = ka <= kb ? here : acc;
      const loser = ka <= kb ? acc : here;
      f.t
        .line(ka <= kb ? L.aWins : L.bWins)
        .say(`${keyOf.get(winner) ?? 0} is smaller, so the other tree hangs off it.`);
      f.attach(winner, loser);
      acc = winner;
      f.mark([], 'compare');
      f.mark([acc], 'found');
    }
    f.mark([], 'path');
    f.mark([], 'active');
    f.mark([acc], 'found');

    // ---- what the two passes bought ------------------------------------------------------
    const two =
      afterOne === null
        ? { merges: 0, order: [], deepest: 0 }
        : drain(cloneNode(afterOne), twoPass);
    const one =
      afterOne === null
        ? { merges: 0, order: [], deepest: 0 }
        : drain(cloneNode(afterOne), onePass);
    const big = LONG_RUN;
    const height = (id: string): number =>
      1 + Math.max(0, ...f.childrenOf(id).map((k) => height(k)));
    f.t
      .line(L.ret)
      .say(
        `${keyOf.get(acc) ?? 0} is the new root, and the heap is ${plural(height(acc), 'level')} deep. ` +
          `The delete-min cost ${plural(compares, 'comparison')} — one per merge, and there is one ` +
          'merge per orphan bar the first, whichever order you fold them in.',
      )
      // Emitted, not merely armed: the closing comparison below arms its own step, so this
      // sentence — the one that gives the answer — was discarded unread.
      .note('the new root');
    f.t
      .line(L.pass2)
      .say(
        'So both folds cost the same here, and both hand back the same key. What differs is the shape ' +
          'left behind, and that bill arrives later. Emptying the rest of this heap costs ' +
          `${plural(two.merges, 'comparison')} folding right to left against ${one.merges} folding ` +
          `left to right — at ${plural(n, 'key')} that gap is noise, and on some inputs the two-pass ` +
          'fold loses. It is an amortised rule, not a per-operation one. Run the same two folds over a ' +
          `heap of ${LONG_KEYS} keys built the same way and the gap is ${big.two} against ${big.one}: ` +
          'the left-to-right fold never shortens the child list, so the heap stays flat and every later ' +
          'delete-min pays for the whole row again.',
      )
      .auxiliary('cost', 'map', {
        inserts,
        'delete-min': compares,
        'drain, here': `${two.merges} v ${one.merges}`,
        [`drain, ${LONG_KEYS} keys`]: `${big.two} v ${big.one}`,
      });
    return f.t.finish();
  },
});
