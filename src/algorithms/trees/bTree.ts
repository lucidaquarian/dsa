import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { columnsOf, MultiwayDrawing } from './multiwayDraw';
import {
  bTreeSchema,
  buildTree,
  emptyTree,
  generateScanInput,
  heightOf,
  inorderKeys,
  insertKey,
  isLeaf,
  levelOf,
  nodeOf,
  readOrder,
  splitAt,
  unique,
  type MultiwayTree,
  type ScanInput,
} from './multiwayInput';

const source = `function insert(tree, key) {
  const path = [];
  let node = tree.root;
  while (!node.leaf) {
    const i = childIndex(node, key);
    path.push(node);
    node = node.children[i];
  }
  insertSorted(node.keys, key);
  while (node.keys.length === M) {
    const parent = path.pop() ?? null;
    const mid = (M - 1) >> 1;
    const median = node.keys[mid];
    const right = new Node(node.keys.slice(mid + 1), node.children.slice(mid + 1));
    node.keys = node.keys.slice(0, mid);
    node.children = node.children.slice(0, mid + 1);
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
function rangeScan(node, lo, hi, out) {
  for (let i = 0; i <= node.keys.length; i++) {
    const left = i === 0 ? -Infinity : node.keys[i - 1];
    const right = i === node.keys.length ? Infinity : node.keys[i];
    if (!node.leaf && left <= hi && right >= lo)
      rangeScan(node.children[i], lo, hi, out);
    if (right >= lo && right <= hi) out.push(right);
  }
  return out;
}
`;

const ORDERS = ['4', '5', '6'];
const list = (values: readonly number[]): string => values.join(', ');

export const bTree = defineAlgorithm({
  id: 'b-tree',
  name: 'B-tree (insert, split and range scan)',
  category: 'tree',
  structure: 'graph',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['b-tree', 'multi-way', 'self-balancing', 'split', 'external-memory'],
  source: { ts: source },
  inputSchema: bTreeSchema,
  generateInput: (seed) => generateScanInput(seed, 11, 5, 'btree'),
  run(input: ScanInput) {
    const order = readOrder(input.order, ORDERS, 5);
    const minKeys = Math.ceil(order / 2) - 1;
    const keys = unique(input.values);
    const t = GraphTracer.fromSpec({ directed: false, weighted: false, nodes: [], edges: [] });
    if (keys.length === 0) {
      t.line(2).say('There are no keys to insert, so the tree stays empty.').note('empty');
      return t.finish();
    }
    const finished = buildTree(keys, order, 'btree');
    const draw = new MultiwayDrawing(t, columnsOf(keys), levelOf(finished, finished.root));
    const tree = emptyTree(order, 'btree');

    let splits = 0;
    let rootSplits = 0;
    let overflowShown = false;
    let walked: string[] = [];

    const summarise = (line: number, message: string): void => {
      t.line(line)
        .say(message)
        .auxiliary('tree', 'map', {
          keys: inorderKeys(tree).length,
          levels: heightOf(tree),
          splits,
        });
    };

    for (const key of keys) {
      walked = [];
      const before = heightOf(tree);
      t.line(1)
        .say(
          `Insert ${key}. This B-tree has order ${order}: a node holds at most ` +
            `${plural(order - 1, 'key')} and has one more child than it has keys, and every ` +
            `node but the root holds at least ${plural(minKeys, 'key')}.`,
        )
        .note('insert');

      insertKey(tree, key, {
        descend(id, index) {
          const node = nodeOf(tree, id);
          walked = [...walked, ...draw.circlesOf(tree, id)];
          const low = node.keys[index - 1];
          const high = node.keys[index];
          const reason =
            low === undefined && high !== undefined
              ? `${key} is below ${high}`
              : high === undefined && low !== undefined
                ? `${key} is above ${low}`
                : low !== undefined && high !== undefined
                  ? `${key} falls between ${low} and ${high}`
                  : `${key} has one way to go`;
          t.line(5)
            .say(
              `${plural(node.keys.length, 'key')} here (${list(node.keys)}) means ` +
                `${plural(node.children.length, 'child', 'children')} to choose from. ` +
                `${reason}, so take that one. One read of this node settles the whole choice.`,
            )
            .highlightNode(walked, 'compare');
        },
        arrive(leaf) {
          const node = nodeOf(tree, leaf);
          walked = [...walked, ...draw.circlesOf(tree, leaf)];
          t.line(4)
            .say(
              node.keys.length === 0
                ? 'The tree is one empty leaf, so the key goes there.'
                : `A leaf holding ${list(node.keys)}: the descent stops, and keys are only ever ` +
                    `added to a leaf.`,
            )
            .highlightNode(walked, 'compare');
        },
        placed(leaf) {
          draw.sync(tree, 9);
          const node = nodeOf(tree, leaf);
          t.line(9)
            .say(
              node.keys.length < order
                ? `${key} goes in; the leaf holds ${list(node.keys)}, which is within the ` +
                    `${plural(order - 1, 'key')} a node of order ${order} may hold.`
                : `${key} goes in and the leaf holds ${list(node.keys)} — ` +
                    `${plural(order, 'key')}, one more than order ${order} allows.`,
            )
            .highlightNode([draw.circle(key, 0)], 'active');
        },
        overflow(id) {
          overflowShown = true;
          t.line(10)
            .say(
              `${list(nodeOf(tree, id).keys)} is over the limit, so split it at the median. ` +
                `Splitting at the median is what keeps both halves at ` +
                `${plural(minKeys, 'key')} or more.`,
            )
            .highlightNode(draw.circlesOf(tree, id), 'error');
        },
        split(report) {
          splits += 1;
          const left = nodeOf(tree, report.node).keys;
          const right = nodeOf(tree, report.right).keys;
          t.line(13)
            .say(
              `The median is ${report.median}, at index ${splitAt(order, false)} of ` +
                `${plural(order, 'key')}. ${list(left)} stays here, ${list(right)} becomes a new ` +
                `node, and both halves are legally filled.`,
            )
            .highlightNode([draw.circle(report.median, report.level)], 'active');
          draw.sync(tree, 14);
          if (report.newRoot) {
            rootSplits += 1;
            t.line(18)
              .say(
                `The root itself was full, so ${report.median} becomes a new root with the two ` +
                  `halves under it. The tree is ${plural(heightOf(tree), 'level')} deep. This is ` +
                  `the only way a B-tree grows taller, and it is why every leaf keeps the same ` +
                  `depth — the whole tree drops a level at once.`,
              )
              .note('root split');
            t.line(18).highlightNode([draw.circle(report.median, report.level + 1)], 'active');
          } else {
            const parent = nodeOf(tree, report.parent ?? tree.root);
            t.line(22)
              .say(
                `${report.median} slots into the parent, which now holds ${list(parent.keys)} ` +
                  `over ${plural(parent.children.length, 'child', 'children')}. The level count ` +
                  `is untouched.`,
              )
              .highlightNode([draw.circle(report.median, report.level + 1)], 'active');
          }
        },
      });

      if (overflowShown) {
        t.line(10).highlightNode([], 'error');
        overflowShown = false;
      }
      const after = heightOf(tree);
      summarise(
        10,
        `${key} is in: ${plural(inorderKeys(tree).length, 'key')} in ${plural(after, 'level')}` +
          (after > before ? ', one more than before — the split reached the root.' : '.'),
      );
    }

    t.line(10).highlightNode([], 'compare');
    t.line(10).highlightNode([], 'active');
    summarise(
      10,
      `All ${plural(keys.length, 'key')} are in, after ${plural(splits, 'split')}, ` +
        `${rootSplits} of them at the root. Every leaf is at depth ${heightOf(tree) - 1}.`,
    );

    // --- the range scan, for the contrast the B+ tree page picks up ---------------------
    const lo = Math.min(input.from, input.to);
    const hi = Math.max(input.from, input.to);
    const hits: number[] = [];
    const found: string[] = [];
    let touched = 0;

    const report = (line: number, message: string): void => {
      t.line(line).say(message).auxiliary('scan', 'map', { hits: hits.length, nodes: touched });
    };

    report(
      27,
      `Now every key from ${lo} to ${hi}. A B-tree keeps keys at every level, so there is no ` +
        `chain of leaves to follow: the scan is an in-order walk that keeps stepping back up ` +
        `into the internal nodes it came from.`,
    );

    const scan = (tree_: MultiwayTree, id: number): void => {
      const node = nodeOf(tree_, id);
      const level = levelOf(tree_, id);
      touched += 1;
      report(
        28,
        isLeaf(node)
          ? `Walk into the leaf ${list(node.keys)} and read it.`
          : `Walk into ${list(node.keys)}. An internal node of a B-tree stores real keys, not ` +
              `only signposts, so the walk has to stop and read them on the way through.`,
      );
      t.line(28).highlightNode(draw.circlesOf(tree_, id), 'compare');
      for (let i = 0; i <= node.keys.length; i++) {
        const low = i === 0 ? -Infinity : (node.keys[i - 1] ?? -Infinity);
        const high = i === node.keys.length ? Infinity : (node.keys[i] ?? Infinity);
        const child = node.children[i];
        if (child !== undefined && low <= hi && high >= lo) {
          scan(tree_, child);
          t.line(28)
            .say(
              `Back up into ${list(node.keys)} to carry on. Every subtree the scan finishes ` +
                `costs a climb back to the node above it.`,
            )
            .highlightNode(draw.circlesOf(tree_, id), 'compare');
        }
        if (high >= lo && high <= hi) {
          hits.push(high);
          found.push(draw.circle(high, level));
          report(33, `${high} is inside the range, so it joins the answer.`);
          t.line(33).highlightNode([...found], 'found');
        }
      }
    };
    scan(tree, tree.root);
    t.line(35).highlightNode([], 'compare');
    report(
      35,
      `${plural(hits.length, 'key')} in range: ${hits.length === 0 ? 'none' : list(hits)}. ` +
        `Reading them cost ${plural(touched, 'node')} — leaves and internal nodes alike, ` +
        `because in a B-tree the data is spread over both.`,
    );
    return t.finish();
  },
});
