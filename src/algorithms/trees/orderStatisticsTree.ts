import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { TreeSide } from '@/engine/trace';
import {
  clampRank,
  generateOrderStatsInput,
  orderStatsSchema,
  type OrderStatsInput,
} from './orderStatsInput';

const source = `function insert(node: Node | null, key: number): Node {
  if (node === null) return { key, left: null, right: null, size: 1 };
  if (key < node.key) node.left = insert(node.left, key);
  else node.right = insert(node.right, key);
  node.size = 1 + size(node.left) + size(node.right);   // repaired on the way back up
  return node;
}

function select(node: Node, k: number): number {
  const left = size(node.left);
  if (k === left + 1) return node.key;                   // the k-th smallest is here
  if (k <= left) return select(node.left, k);
  return select(node.right, k - left - 1);               // skip the left subtree and the node
}

function rank(node: Node | null, key: number): number {
  if (node === null) return 0;
  if (key < node.key) return rank(node.left, key);
  if (key === node.key) return size(node.left) + 1;
  return size(node.left) + 1 + rank(node.right, key);    // all of the left, plus the node
}
`;

/** "1st", "2nd", "3rd", "11th": the narration reads badly with a bare number. */
function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const last = n % 10;
  return `${n}${last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th'}`;
}

export const orderStatisticsTree = defineAlgorithm({
  id: 'order-statistics-tree',
  name: 'Order-statistics tree',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['binary-search-tree', 'subtree size', 'select', 'rank'],
  source: { ts: source },
  inputSchema: orderStatsSchema,
  generateInput: (seed) => generateOrderStatsInput(seed),
  run(input: OrderStatsInput) {
    const t = TreeTracer.empty();
    const values = input.values.slice();
    const n = values.length;
    if (n === 0) {
      t.line(2).say('There are no keys, so there is no tree to count through.').note('empty');
      return t.finish();
    }

    const nid = (key: number) => `k${key}`;
    const sizeOf = (id: string | null): number =>
      id === null ? 0 : Number(t.node(id).meta.s ?? 0);
    const keyOf = (id: string) => Number(t.value(id));

    // ---- build, fixing sizes on the way back up --------------------------------
    const path: string[] = [];
    const insert = (cur: string | null, key: number, parent: string | null, side: TreeSide) => {
      if (cur === null) {
        const created = t
          .line(2)
          .say(
            parent === null
              ? `The tree is empty, so ${key} becomes the root. A node on its own has exactly one key beneath it, counting itself.`
              : `The slot below ${parent === null ? '' : keyOf(parent)} is empty, so ${key} lands here. A fresh leaf covers one key: itself.`,
          )
          .createNode(key, nid(key));
        if (parent === null) t.setRoot(created);
        else t.setChild(parent, side, created);
        t.line(2).setNodeMeta(created, 's', 1);
        return;
      }
      path.push(cur);
      const v = keyOf(cur);
      const goLeft = key < v;
      t.line(goLeft ? 3 : 4)
        .say(
          `Inserting ${key}: it is ${goLeft ? 'smaller' : 'larger'} than ${v}, so it belongs in the ${goLeft ? 'left' : 'right'} subtree. That is an ordinary search tree descent — nothing about the sizes changes where a key goes.`,
        )
        .highlightNode([...path], 'path');
      insert(goLeft ? t.left(cur) : t.right(cur), key, cur, goLeft ? 'left' : 'right');
      const left = sizeOf(t.left(cur));
      const right = sizeOf(t.right(cur));
      t.line(5)
        .say(
          `Back up through ${v}. Its subtree gained a key, so its stored size is recomputed from its children: 1 + ${left} + ${right} = ${1 + left + right}. Every node on the way down is on the way back up too, so the whole insert still costs one descent.`,
        )
        .setNodeMeta(cur, 's', 1 + left + right);
    };

    values.forEach((key, i) => {
      path.length = 0;
      insert(t.root, key, null, 'left');
      // The build is four fifths of this run and the two questions are at the end of it, so the
      // axis needs a marker here too. It goes on the step after the first key lands, which is
      // where the build begins; a marker on the opening step is one the axis's left end is.
      if (i === 0) {
        t.line(5)
          .say(
            'Every key from here lands by an ordinary search-tree descent. The extra work is ' +
              'on the way back up, where each node the key passed recomputes how many keys sit ' +
              'in its own subtree.',
          )
          .phase('build');
      }
    });
    const root = t.root ?? nid(values[0] ?? 0);
    t.line(6)
      .say(
        `The tree holds ${plural(n, 'key')}, and every node carries one extra number: how many keys sit in its own subtree. The root says ${sizeOf(root)}, which is all of them. Nothing else about the tree changed — this is a plain search tree with a counter bolted onto each node.`,
      )
      .highlightNode([], 'path');

    // ---- select: the k-th smallest ---------------------------------------------
    const k = clampRank(input.k, n);
    const selectPath: string[] = [];
    let cur: string | null = root;
    let want = k;
    let selected: number | null = null;

    // The second of three phases: the build above, then the two questions the stored sizes
    // answer. Both labels carry a number and they are different kinds of number — a position for
    // select, a key for rank — so the ordinal says which: 'select 7th' asks for the key at a
    // position, 'rank 49' asks for the position of a key.
    t.line(9)
      .say(
        `Now: which key is the ${ordinal(k)} smallest? Without the sizes this needs an in-order walk, counting keys off until the ${ordinal(k)} turns up, which can mean reading every key in the tree. With them it is a descent whatever k is, because at every node the size of the left subtree says exactly how many keys come before it.`,
      )
      .phase(`select ${ordinal(k)}`);
    t.highlightNode([root], 'visited');
    while (cur !== null) {
      selectPath.push(cur);
      const left = sizeOf(t.left(cur));
      const v = keyOf(cur);
      if (want === left + 1) {
        selected = v;
        t.line(11)
          .say(
            `${plural(left, 'key')} lie to the left of ${v} in this subtree, so ${v} is the one asked for: the ${ordinal(want)} smallest here, and the ${ordinal(k)} overall.`,
          )
          .highlightNode([...selectPath], 'visited');
        break;
      }
      if (want <= left) {
        t.line(12)
          .say(
            `${v} has ${plural(left, 'key')} before it, and ${want} is not past that, so the answer is inside the left subtree — and it is still the ${ordinal(want)} smallest in there, because nothing was skipped.`,
          )
          .highlightNode([...selectPath], 'visited');
        cur = t.left(cur);
      } else {
        t.line(13)
          .say(
            `${v} has only ${plural(left, 'key')} before it, so the ${ordinal(want)} smallest is further right. Going right discards those ${left} and ${v} itself, so the question shrinks to the ${ordinal(want - left - 1)} smallest of the right subtree.`,
          )
          .highlightNode([...selectPath], 'visited');
        want -= left + 1;
        cur = t.right(cur);
      }
    }
    const found = selectPath[selectPath.length - 1] ?? root;
    t.auxiliary('select', 'map', {
      k,
      'k-th smallest': selected ?? '-',
      'nodes read': selectPath.length,
    });
    t.line(11)
      .say(
        `The ${ordinal(k)} smallest key is ${selected ?? '-'}, found by reading ${plural(selectPath.length, 'node')} out of ${n}. No subtree was counted; each step only read a number that was already stored.`,
      )
      .highlightNode([found], 'found');

    // ---- rank: the inverse question --------------------------------------------
    const target = input.rankOf;
    const rankPath: string[] = [];
    let walk: string | null = root;
    let before = 0;
    let rank: number | null = null;

    t.line(16)
      .say(
        `The opposite question uses the same numbers: where does ${target} come in the sorted order? Walk down as if searching for it, and every time the walk goes right, add up everything it just stepped over.`,
      )
      .phase(`rank ${String(target)}`);
    t.highlightNode([], 'visited');
    while (walk !== null) {
      rankPath.push(walk);
      const left = sizeOf(t.left(walk));
      const v = keyOf(walk);
      if (target === v) {
        rank = before + left + 1;
        t.line(19)
          .say(
            `Here is ${target}. ${plural(left, 'key')} sit in its left subtree and ${plural(before, 'key')} were stepped over on the way, so ${before} + ${left} + 1 = ${rank}: it is the ${ordinal(rank)} smallest.`,
          )
          .highlightNode([...rankPath], 'compare');
        break;
      }
      if (target < v) {
        t.line(18)
          .say(
            `${target} is below ${v}, so go left. Nothing is added: everything skipped this way is larger than ${target}, and rank only counts what is smaller.`,
          )
          .highlightNode([...rankPath], 'compare');
        walk = t.left(walk);
      } else {
        before += left + 1;
        t.line(20)
          .say(
            `${target} is above ${v}, so it is somewhere to the right — and the whole left subtree of ${v}, plus ${v}, is smaller than it. That is ${left} + 1 more keys accounted for, ${before} so far, without visiting any of them.`,
          )
          .highlightNode([...rankPath], 'compare');
        walk = t.right(walk);
      }
    }
    t.auxiliary('rank', 'map', {
      key: target,
      rank: rank ?? 'absent',
      'nodes read': rankPath.length,
    });
    t.line(20)
      .say(
        rank === null
          ? `${target} is not in the tree, so it has no rank; the walk fell off the bottom after ${plural(rankPath.length, 'node')}. Both questions are still one descent each, and both are paid for by the single number kept on every node.`
          : `${target} is the ${ordinal(rank)} smallest, from ${plural(rankPath.length, 'node')}. Select and rank are inverses — select(${rank}) would come back to ${target} — and both cost one descent, because the size on each node replaces counting the subtree beneath it.`,
      )
      .highlightNode([found], 'found');
    return t.finish();
  },
});
