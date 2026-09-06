import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { columnsOf, MultiwayDrawing } from './multiwayDraw';
import {
  buildTree,
  emptyTree,
  generateMultiwayInput,
  heightOf,
  inorderKeys,
  insertKey,
  levelOf,
  nodeOf,
  twoThreeSchema,
  unique,
  type MultiwayInput,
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
  while (node.keys.length === 3) {
    const parent = path.pop() ?? null;
    const median = node.keys[1];
    const right = new Node(node.keys.slice(2), node.children.slice(2));
    node.keys = node.keys.slice(0, 1);
    node.children = node.children.slice(0, 2);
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
`;

const ORDER = 3;

/** A key list as the reader sees it on the canvas: `31` or `31, 58`. */
const list = (values: readonly number[]): string => values.join(', ');

/** The name a 2-3 tree gives a node with this many keys. */
const shape = (count: number): string => `${count + 1}-node`;

export const twoThreeTree = defineAlgorithm({
  id: 'two-three-tree',
  name: '2-3 tree (insert and split)',
  category: 'tree',
  structure: 'graph',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['2-3-tree', 'multi-way', 'self-balancing', 'split'],
  source: { ts: source },
  inputSchema: twoThreeSchema,
  generateInput: (seed) => generateMultiwayInput(seed, 9),
  run(input: MultiwayInput) {
    const keys = unique(input.values);
    const t = GraphTracer.fromSpec({ directed: false, weighted: false, nodes: [], edges: [] });
    if (keys.length === 0) {
      t.line(2).say('There are no keys to insert, so the tree stays empty.').note('empty');
      return t.finish();
    }
    // The finished tree is built silently first, only to learn how many levels the drawing has
    // to leave room for. Nothing else about it is used: the run below builds its own tree.
    const finished = buildTree(keys, ORDER, 'btree');
    const draw = new MultiwayDrawing(t, columnsOf(keys), levelOf(finished, finished.root));
    const tree = emptyTree(ORDER, 'btree');

    let splits = 0;
    let rootSplits = 0;
    let overflowShown = false;
    /** Circles lit up on the way down, so the whole descent stays visible rather than one node. */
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
        .say(`Insert ${key}. Every key arrives in a leaf; nothing is ever added anywhere else.`)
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
              `This ${shape(node.keys.length)} holds ${list(node.keys)}. ${reason}, so follow ` +
                `the child in that gap.`,
            )
            .highlightNode(walked, 'compare');
        },
        arrive(leaf) {
          const node = nodeOf(tree, leaf);
          walked = [...walked, ...draw.circlesOf(tree, leaf)];
          t.line(4)
            .say(
              node.keys.length === 0
                ? 'The tree is a single empty leaf, so that is where the key goes.'
                : `A leaf: no children to follow. It holds ${list(node.keys)}.`,
            )
            .highlightNode(walked, 'compare');
        },
        placed(leaf) {
          draw.sync(tree, 9);
          const node = nodeOf(tree, leaf);
          t.line(9)
            .say(
              node.keys.length < ORDER
                ? `${key} slots into the leaf, which now holds ${list(node.keys)}. A 2-3 node ` +
                    `may hold one or two keys, so this one is legal and the insert is over.`
                : `${key} slots into the leaf, which now holds ${list(node.keys)}. Three keys ` +
                    `is one too many: only a split can fix that.`,
            )
            .highlightNode([draw.circle(key, 0)], 'active');
        },
        overflow(id) {
          overflowShown = true;
          t.line(10)
            .say(
              `${list(nodeOf(tree, id).keys)} is a temporary 4-node, which a 2-3 tree does not ` +
                `allow. Split it into two nodes and send the middle key up.`,
            )
            .highlightNode(draw.circlesOf(tree, id), 'error');
        },
        split(report) {
          splits += 1;
          const left = nodeOf(tree, report.node).keys;
          const right = nodeOf(tree, report.right).keys;
          t.line(13)
            .say(
              `${report.median} is the middle key. ${list(left)} stays on the left, ` +
                `${list(right)} becomes a node on the right, and ${report.median} leaves this ` +
                `level altogether.`,
            )
            .highlightNode([draw.circle(report.median, report.level)], 'active');
          draw.sync(tree, 14);
          if (report.newRoot) {
            rootSplits += 1;
            t.line(18)
              .say(
                `There was no parent to take ${report.median}, so it becomes a new root above ` +
                  `the two halves. The tree is now ${plural(heightOf(tree), 'level')} tall — a ` +
                  `root split is the only thing that can add one, and it lifts every leaf at ` +
                  `once, so they all stay at the same depth.`,
              )
              .note('root split');
            t.line(18).highlightNode([draw.circle(report.median, report.level + 1)], 'active');
          } else {
            const parent = nodeOf(tree, report.parent ?? tree.root);
            t.line(22)
              .say(
                `${report.median} joins its parent, which now holds ${list(parent.keys)} and ` +
                  `${plural(parent.children.length, 'child', 'children')}. The parent absorbed ` +
                  `a key without gaining a level, so the tree is no taller than it was.`,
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
        `${key} is in. ${plural(inorderKeys(tree).length, 'key')} in ` +
          plural(after, 'level') +
          (after > before
            ? ', one more than before, because the split reached the root.'
            : '; the height did not move.'),
      );
    }

    t.line(10).highlightNode([], 'compare');
    t.line(10).highlightNode([], 'active');
    summarise(
      10,
      `All ${plural(keys.length, 'key')} are in, after ${plural(splits, 'split')}, ` +
        `${rootSplits} of them at the root. Every leaf sits at depth ${heightOf(tree) - 1}, ` +
        `because the tree only ever grew from the top.`,
    );
    return t.finish();
  },
});
