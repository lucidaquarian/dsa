import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generateTreeInput, treeSchema, type TreeInput } from './input';

const source = `function insert(node: Node | null, value: number): Node {
  if (node === null) return new Node(value);
  if (value < node.value) node.left = insert(node.left, value);
  else node.right = insert(node.right, value);
  update(node);
  const balance = height(node.left) - height(node.right);
  if (balance > 1 && value < node.left.value) return rotateRight(node);
  if (balance < -1 && value >= node.right.value) return rotateLeft(node);
  if (balance > 1) { node.left = rotateLeft(node.left); return rotateRight(node); }
  if (balance < -1) { node.right = rotateRight(node.right); return rotateLeft(node); }
  return node;
}
function rotateRight(y: Node): Node {
  const x = y.left!;
  y.left = x.right;
  x.right = y;
  update(y); update(x);
  return x;
}
function rotateLeft(x: Node): Node {
  const y = x.right!;
  x.right = y.left;
  y.left = x;
  update(x); update(y);
  return y;
}
`;

export const avlInsert = defineAlgorithm({
  id: 'avl-insert',
  name: 'AVL insert (with rotations)',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(log n)',
  },
  tags: ['avl', 'self-balancing', 'rotations', 'recursion'],
  source: { ts: source },
  inputSchema: treeSchema,
  generateInput: (seed) => generateTreeInput(seed),
  run(input: TreeInput) {
    const t = TreeTracer.empty();

    const bf = (id: string) => t.height(t.left(id)) - t.height(t.right(id));
    /** Refreshes the balance-factor label of a node (`update` in the source). */
    const update = (id: string, line: number) => {
      t.line(line)
        .say(`Update ${t.value(id)}: height ${t.height(id)}, balance ${bf(id)}.`)
        .setNodeMeta(id, 'bf', bf(id));
    };
    /** Attaches `child` where `id` used to hang: under its parent, or as the root. */
    const replace = (
      p: { parent: string; side: 'left' | 'right' } | null,
      child: string,
      line: number,
      say: string,
    ) => {
      if (p) t.line(line).say(say).setChild(p.parent, p.side, child);
      else t.line(line).say(say).setRoot(child);
    };

    const rotateRight = (y: string, line: number): string => {
      const x = t.left(y);
      const slot = t.parentOf(y);
      if (x === null) throw new Error('rotateRight needs a left child');
      const t2 = t.right(x);
      t.line(line)
        .say(`Rotate right around ${t.value(y)}: its left child ${t.value(x)} moves up.`)
        .rotate(y, 'right');
      t.line(15)
        .say(
          t2
            ? `${t.value(x)}'s right subtree (${t.value(t2)}) becomes ${t.value(y)}'s left subtree.`
            : `${t.value(y)}'s left slot becomes empty for now.`,
        )
        .setChild(y, 'left', t2);
      t.line(16)
        .say(`${t.value(y)} becomes the right child of ${t.value(x)}.`)
        .setChild(x, 'right', y);
      replace(slot, x, 18, `${t.value(x)} takes ${t.value(y)}'s old place.`);
      update(y, 17);
      update(x, 17);
      return x;
    };

    const rotateLeft = (x: string, line: number): string => {
      const y = t.right(x);
      const slot = t.parentOf(x);
      if (y === null) throw new Error('rotateLeft needs a right child');
      const t2 = t.left(y);
      t.line(line)
        .say(`Rotate left around ${t.value(x)}: its right child ${t.value(y)} moves up.`)
        .rotate(x, 'left');
      t.line(22)
        .say(
          t2
            ? `${t.value(y)}'s left subtree (${t.value(t2)}) becomes ${t.value(x)}'s right subtree.`
            : `${t.value(x)}'s right slot becomes empty for now.`,
        )
        .setChild(x, 'right', t2);
      t.line(23)
        .say(`${t.value(x)} becomes the left child of ${t.value(y)}.`)
        .setChild(y, 'left', x);
      replace(slot, y, 25, `${t.value(y)} takes ${t.value(x)}'s old place.`);
      update(x, 24);
      update(y, 24);
      return y;
    };

    /** Inserts below `node` and returns the id now at that position. */
    const insert = (
      node: string | null,
      value: number,
      parent: string | null,
      side: 'left' | 'right' | null,
    ): string => {
      if (node === null) {
        const id = t.createNode(value);
        if (parent && side)
          t.line(2)
            .say(`Empty slot: attach ${value} as the ${side} child of ${t.value(parent)}.`)
            .setChild(parent, side, id);
        else t.line(2).say(`The tree is empty, so ${value} becomes the root.`).setRoot(id);
        t.setNodeMeta(id, 'bf', 0);
        return id;
      }
      const nv = Number(t.value(node));
      t.line(1).say(`At ${nv}.`).pointer('cur', node);
      if (value < nv) {
        t.line(3).say(`${value} < ${nv}: go left.`).highlightNode([node], 'compare');
        insert(t.left(node), value, node, 'left');
      } else {
        t.line(4)
          .say(`${value} ${value === nv ? '=' : '>'} ${nv}: go right.`)
          .highlightNode([node], 'compare');
        insert(t.right(node), value, node, 'right');
      }
      t.pointer('cur', node);
      update(node, 5);
      const balance = bf(node);
      t.line(6)
        .say(
          `Balance of ${nv} is ${balance}.${Math.abs(balance) > 1 ? ' That is out of range; rebalance.' : ' Fine.'}`,
        )
        .note('balance');
      const left = t.left(node);
      const right = t.right(node);
      if (balance > 1 && left !== null && value < Number(t.value(left))) {
        t.line(7).say('Left-left case: one right rotation.').note('LL');
        return rotateRight(node, 7);
      }
      if (balance < -1 && right !== null && value >= Number(t.value(right))) {
        t.line(8).say('Right-right case: one left rotation.').note('RR');
        return rotateLeft(node, 8);
      }
      if (balance > 1 && left !== null) {
        t.line(9)
          .say('Left-right case: rotate the left child left, then this node right.')
          .note('LR');
        rotateLeft(left, 9);
        return rotateRight(node, 9);
      }
      if (balance < -1 && right !== null) {
        t.line(10)
          .say('Right-left case: rotate the right child right, then this node left.')
          .note('RL');
        rotateRight(right, 10);
        return rotateLeft(node, 10);
      }
      return node;
    };

    for (const value of input.values) {
      t.line(1).say(`Insert ${value}.`).note('insert');
      insert(t.root, value, null, null);
      t.pointer('cur', null);
      t.highlightNode([], 'compare');
      t.line(11)
        .say(`${value} inserted; every balance factor is within -1 to 1.`)
        .auxiliary('inserted', 'array', t.inorderValues());
    }
    return t.finish();
  },
});
