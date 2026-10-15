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
  twoThreeFourSchema,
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
  while (node.keys.length === 4) {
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

const ORDER = 4;

const list = (values: readonly number[]): string => values.join(', ');

/** A 2-3-4 tree names a node by its child count: one key is a 2-node, three keys a 4-node. */
const shape = (count: number): string => `${count + 1}-node`;

export const twoThreeFourTree = defineAlgorithm({
  id: 'two-three-four-tree',
  name: '2-3-4 tree (insert and split)',
  category: 'tree',
  structure: 'graph',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['2-3-4-tree', 'multi-way', 'self-balancing', 'split'],
  source: { ts: source },
  inputSchema: twoThreeFourSchema,
  generateInput: (seed) => generateMultiwayInput(seed, 10),
  run(input: MultiwayInput) {
    const keys = unique(input.values);
    const t = GraphTracer.fromSpec({ directed: false, weighted: false, nodes: [], edges: [] });
    if (keys.length === 0) {
      t.line(2).say('There are no keys to insert, so the tree stays empty.').note('empty');
      return t.finish();
    }
    const finished = buildTree(keys, ORDER, 'btree');
    const draw = new MultiwayDrawing(t, columnsOf(keys), levelOf(finished, finished.root));
    const tree = emptyTree(ORDER, 'btree');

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
          `Insert ${key}. A 2-3-4 node may hold one, two or three keys, so there is more room ` +
            `to absorb a key here than a 2-3 tree has.`,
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
              `A ${shape(node.keys.length)} holding ${list(node.keys)} splits the number line ` +
                `into ${plural(node.keys.length + 1, 'stretch', 'stretches')}. ${reason}, so ` +
                `take that child.`,
            )
            .highlightNode(walked, 'compare');
        },
        arrive(leaf) {
          const node = nodeOf(tree, leaf);
          walked = [...walked, ...draw.circlesOf(tree, leaf)];
          t.line(4)
            .say(
              node.keys.length === 0
                ? 'The tree is one empty leaf, so the key goes straight in.'
                : `A leaf holding ${list(node.keys)}. This is where the key lands.`,
            )
            .highlightNode(walked, 'compare');
        },
        placed(leaf) {
          draw.sync(tree, 9);
          const node = nodeOf(tree, leaf);
          t.line(9)
            .say(
              node.keys.length < ORDER
                ? `${key} goes in and the leaf is a ${shape(node.keys.length)} holding ` +
                    `${list(node.keys)}. Still within the limit of three keys, so the insert ends ` +
                    `here with no split at all.`
                : `${key} goes in and the leaf now holds ${list(node.keys)}: four keys, a ` +
                    `temporary 5-node, which a 2-3-4 tree does not allow. The split that fixes ` +
                    `it comes before the insert is over.`,
            )
            .highlightNode([draw.circle(key, 0)], 'active');
        },
        overflow(id) {
          overflowShown = true;
          t.line(10)
            .say(
              `${list(nodeOf(tree, id).keys)} is over the limit. Split it, and send its middle ` +
                `key up to the level above.`,
            )
            .highlightNode(draw.circlesOf(tree, id), 'error');
        },
        split(report) {
          splits += 1;
          const left = nodeOf(tree, report.node).keys;
          const right = nodeOf(tree, report.right).keys;
          t.line(13)
            .say(
              `The middle key is ${report.median}. ${list(left)} stays behind, ${list(right)} ` +
                `becomes a separate node, and ${report.median} rises to separate the two.`,
            )
            .highlightNode([draw.circle(report.median, report.level)], 'active');
          draw.sync(tree, 14);
          if (report.newRoot) {
            rootSplits += 1;
            t.line(17)
              .say(
                `${report.median} had no parent to rise into, so it becomes a new root on a new ` +
                  `level. The tree is ${plural(heightOf(tree), 'level')} tall now. Every other ` +
                  `split leaves the height alone: this is the one that does not.`,
              )
              .note('root split');
            t.line(17).highlightNode([draw.circle(report.median, report.level + 1)], 'active');
          } else {
            const parent = nodeOf(tree, report.parent ?? tree.root);
            t.line(22)
              .say(
                `The parent takes ${report.median} and is now a ${shape(parent.keys.length)} ` +
                  `holding ${list(parent.keys)} over ` +
                  `${plural(parent.children.length, 'child', 'children')}. It gained a key and a ` +
                  `child, not a level, so the height is unchanged.`,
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
          (after > before
            ? '. The split ran all the way to the root, which is why the height moved.'
            : '. No split reached the root, so the height did not move.'),
      );
    }

    t.line(10).highlightNode([], 'compare');
    t.line(10).highlightNode([], 'active');
    summarise(
      10,
      `All ${plural(keys.length, 'key')} are in, after ${plural(splits, 'split')}, ` +
        `${rootSplits} of them at the root. Every leaf is at depth ${heightOf(tree) - 1}: the ` +
        `tree grew upward from the root, never downward from a leaf.`,
    );
    return t.finish();
  },
});
