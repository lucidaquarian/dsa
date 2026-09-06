import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { columnsOf, MultiwayDrawing } from './multiwayDraw';
import {
  bPlusSchema,
  buildTree,
  childIndex,
  emptyTree,
  generateScanInput,
  heightOf,
  insertKey,
  isLeaf,
  leafKeys,
  leavesOf,
  levelOf,
  nodeOf,
  readOrder,
  unique,
  type ScanInput,
} from './multiwayInput';

const source = `function insert(tree, key) {
  const path = [];
  let node = tree.root;
  while (!node.leaf) {
    path.push(node);
    node = node.children[childIndex(node, key)];
  }
  insertSorted(node.keys, key);
  while (node.keys.length === M) {
    const parent = path.pop() ?? null;
    const leaf = node.leaf;
    const mid = leaf ? M >> 1 : (M - 1) >> 1;
    const median = node.keys[mid];
    const right = new Node(node.keys.slice(leaf ? mid : mid + 1), node.children.slice(mid + 1));
    node.keys = node.keys.slice(0, mid);
    node.children = node.children.slice(0, mid + 1);
    if (leaf) { right.next = node.next; node.next = right; }
    if (parent === null) {
      tree.root = new Node([median], [node, right]);
      return;
    }
    const slot = parent.children.indexOf(node);
    parent.keys.splice(slot, 0, median);
    parent.children.splice(slot + 1, 0, right);
    node = parent;
  }
}
function rangeScan(tree, lo, hi) {
  let node = tree.root;
  while (!node.leaf) node = node.children[childIndex(node, lo)];
  const out = [];
  while (node !== null) {
    for (const key of node.keys) {
      if (key > hi) return out;
      if (key >= lo) out.push(key);
    }
    node = node.next;
  }
  return out;
}
`;

const ORDERS = ['4', '5'];
const list = (values: readonly number[]): string => values.join(', ');

export const bPlusTree = defineAlgorithm({
  id: 'b-plus-tree',
  name: 'B+ tree (leaves hold the data, and are linked)',
  category: 'tree',
  structure: 'graph',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['b-plus-tree', 'multi-way', 'self-balancing', 'leaf-chain', 'range-query'],
  source: { ts: source },
  inputSchema: bPlusSchema,
  generateInput: (seed) => generateScanInput(seed, 11, 4, 'bplus'),
  run(input: ScanInput) {
    const order = readOrder(input.order, ORDERS, 4);
    const keys = unique(input.values);
    const t = GraphTracer.fromSpec({ directed: false, weighted: false, nodes: [], edges: [] });
    if (keys.length === 0) {
      t.line(2).say('There are no keys to insert, so the tree stays empty.').note('empty');
      return t.finish();
    }
    const finished = buildTree(keys, order, 'bplus');
    const draw = new MultiwayDrawing(t, columnsOf(keys), levelOf(finished, finished.root));
    const tree = emptyTree(order, 'bplus');

    let splits = 0;
    let rootSplits = 0;
    let overflowShown = false;
    let walked: string[] = [];

    const summarise = (line: number, message: string): void => {
      t.line(line)
        .say(message)
        .auxiliary('tree', 'map', {
          keys: leafKeys(tree).length,
          levels: heightOf(tree),
          leaves: leavesOf(tree).length,
        });
    };

    for (const key of keys) {
      walked = [];
      const before = heightOf(tree);
      t.line(1)
        .say(
          `Insert ${key}. In a B+ tree every key ends up in a leaf; the keys above are copies ` +
            `kept only to steer the search.`,
        )
        .note('insert');

      insertKey(tree, key, {
        descend(id, index) {
          const node = nodeOf(tree, id);
          walked = [...walked, ...draw.circlesOf(tree, id)];
          const separator = node.keys[index];
          const previous = node.keys[index - 1];
          const reason =
            separator !== undefined
              ? `${key} is below the separator ${separator}`
              : previous !== undefined
                ? `${key} is at or above the last separator ${previous}`
                : `there is one child to take`;
          t.line(5)
            .say(
              `Signposts here: ${list(node.keys)}. ${reason}, so take that child. None of these ` +
                `numbers is the data — each one is a copy of the smallest key of the subtree to ` +
                `its right.`,
            )
            .highlightNode(walked, 'compare');
        },
        arrive(leaf) {
          const node = nodeOf(tree, leaf);
          walked = [...walked, ...draw.circlesOf(tree, leaf)];
          t.line(4)
            .say(
              node.keys.length === 0
                ? 'The tree is one empty leaf, and a leaf is the only place a key may live.'
                : `A leaf holding ${list(node.keys)}. This is the level that holds real data.`,
            )
            .highlightNode(walked, 'compare');
        },
        placed(leaf) {
          draw.sync(tree, 8);
          const node = nodeOf(tree, leaf);
          t.line(8)
            .say(
              node.keys.length < order
                ? `${key} joins the leaf, which now holds ${list(node.keys)}. Within the limit, ` +
                    `so the chain of leaves is unchanged.`
                : `${key} joins the leaf, which now holds ${list(node.keys)} — ` +
                    `${plural(order, 'key')}, one over the limit for order ${order}.`,
            )
            .highlightNode([draw.circle(key, 0)], 'active');
        },
        overflow(id) {
          overflowShown = true;
          t.line(9)
            .say(
              `${list(nodeOf(tree, id).keys)} is full. Split it, and either copy or lift its ` +
                `middle key depending on whether this is a leaf.`,
            )
            .highlightNode(draw.circlesOf(tree, id), 'error');
        },
        split(report) {
          splits += 1;
          const left = nodeOf(tree, report.node).keys;
          const right = nodeOf(tree, report.right).keys;
          t.line(13)
            .say(
              report.copied
                ? `A leaf split: ${list(left)} stays, ${list(right)} becomes the next leaf, and ` +
                    `${report.median} is *copied* upward. It stays down here too, because a B+ ` +
                    `tree may not lose data out of the leaves.`
                : `An internal split: ${list(left)} stays, ${list(right)} becomes a new node, ` +
                    `and the separator ${report.median} moves up. A separator is only a ` +
                    `signpost, so moving it loses nothing.`,
            )
            .highlightNode([draw.circle(report.median, report.level)], 'active');
          draw.sync(tree, report.copied ? 17 : 14);
          if (report.copied) {
            t.line(17)
              .say(
                `The new leaf is spliced into the chain right after the old one, so the leaves ` +
                  `still read left to right as one sorted sequence. That link is the whole ` +
                  `reason this page exists.`,
              )
              .highlightNode([draw.circle(report.median, 0)], 'active');
          }
          if (report.newRoot) {
            rootSplits += 1;
            t.line(19)
              .say(
                `Nothing above to take ${report.median}, so it becomes a new root and the tree ` +
                  `is ${plural(heightOf(tree), 'level')} deep. Only a root split changes the ` +
                  `depth, and it changes it for every leaf at once.`,
              )
              .note('root split');
            t.line(19).highlightNode([draw.circle(report.median, report.level + 1)], 'active');
          } else {
            const parent = nodeOf(tree, report.parent ?? tree.root);
            t.line(23)
              .say(
                `${report.median} joins the parent's signposts, which are now ` +
                  `${list(parent.keys)} over ` +
                  `${plural(parent.children.length, 'child', 'children')}. No new level.`,
              )
              .highlightNode([draw.circle(report.median, report.level + 1)], 'active');
          }
        },
      });

      if (overflowShown) {
        t.line(9).highlightNode([], 'error');
        overflowShown = false;
      }
      const after = heightOf(tree);
      summarise(
        9,
        `${key} is in: ${plural(leafKeys(tree).length, 'key')} across ` +
          `${plural(leavesOf(tree).length, 'leaf', 'leaves')}, in ${plural(after, 'level')}` +
          (after > before ? ', one more than before, because the split reached the root.' : '.'),
      );
    }

    t.line(9).highlightNode([], 'compare');
    t.line(9).highlightNode([], 'active');
    summarise(
      9,
      `All ${plural(keys.length, 'key')} are in the leaves, after ${plural(splits, 'split')}, ` +
        `${rootSplits} of them at the root. The teal links join the leaves into one sorted ` +
        `chain from end to end.`,
    );

    // --- the range scan: one descent, then the chain -------------------------------------
    const lo = Math.min(input.from, input.to);
    const hi = Math.max(input.from, input.to);
    const hits: number[] = [];
    const found: string[] = [];
    const followed: string[] = [];
    let touched = 0;

    const report = (line: number, message: string): void => {
      t.line(line).say(message).auxiliary('scan', 'map', { hits: hits.length, nodes: touched });
    };

    report(
      28,
      `Now every key from ${lo} to ${hi}. Descend once to find where ${lo} lives, then walk the ` +
        `leaf chain and stop when the keys pass ${hi}.`,
    );

    let cursor = tree.root;
    const path: string[] = [];
    while (!isLeaf(nodeOf(tree, cursor))) {
      const node = nodeOf(tree, cursor);
      touched += 1;
      path.push(...draw.circlesOf(tree, cursor));
      report(30, `Signposts ${list(node.keys)}: follow the one that covers ${lo}.`);
      t.line(30).highlightNode([...path], 'compare');
      cursor = node.children[childIndex(tree, node, lo)] ?? cursor;
    }

    let steps = 0;
    let stopped = false;
    while (!stopped) {
      const node = nodeOf(tree, cursor);
      touched += 1;
      report(
        32,
        steps === 0
          ? `The descent lands on the leaf ${list(node.keys)}. From here on the tree is not ` +
              `touched again.`
          : `Follow the link to the next leaf, ${list(node.keys)}. No climbing back up, no ` +
              `second descent: one pointer, one leaf.`,
      );
      t.line(32).highlightNode(draw.circlesOf(tree, cursor), 'compare');
      for (const key of node.keys) {
        if (key > hi) {
          report(34, `${key} is past ${hi}, so the scan stops here without reading another leaf.`);
          stopped = true;
          break;
        }
        if (key < lo) continue;
        hits.push(key);
        found.push(draw.circle(key, 0));
        report(35, `${key} is in range.`);
        t.line(35).highlightNode([...found], 'found');
      }
      if (stopped) break;
      const next = node.next;
      if (next === null) {
        report(37, 'That was the last leaf in the chain, so the scan is over.');
        break;
      }
      const last = node.keys[node.keys.length - 1];
      const first = nodeOf(tree, next).keys[0];
      if (last !== undefined && first !== undefined) {
        followed.push(draw.chainEdge(last, first));
        t.line(37).highlightEdge([...followed], 'active');
      }
      cursor = next;
      steps += 1;
    }

    t.line(39).highlightNode([], 'compare');
    report(
      39,
      `${plural(hits.length, 'key')} in range: ${hits.length === 0 ? 'none' : list(hits)}. ` +
        `The scan read ${plural(touched, 'node')} — the descent, then ` +
        `${plural(steps + 1, 'leaf', 'leaves')} along the chain. A B-tree has no such chain, so ` +
        `it must walk back up through its internal nodes instead.`,
    );
    return t.finish();
  },
});
