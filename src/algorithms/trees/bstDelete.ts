import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generateTreeValueInput, treeValueSchema, type TreeValueInput } from './input';

const source = `function remove(root: Node | null, value: number): Node | null {
  let parent: Node | null = null;
  let cur = root;
  while (cur !== null && cur.value !== value) {
    parent = cur;
    cur = value < cur.value ? cur.left : cur.right;
  }
  if (cur === null) return root;
  if (cur.left !== null && cur.right !== null) {
    let succParent = cur;
    let succ = cur.right;
    while (succ.left !== null) { succParent = succ; succ = succ.left; }
    cur.value = succ.value;
    parent = succParent;
    cur = succ;
  }
  const child = cur.left ?? cur.right;
  if (parent === null) return child;
  if (parent.left === cur) parent.left = child; else parent.right = child;
  return root;
}
`;

export const bstDelete = defineAlgorithm({
  id: 'bst-delete',
  name: 'BST delete',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(1)', average: 'O(log n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['binary-search-tree', 'mutation', 'successor'],
  source: { ts: source },
  inputSchema: treeValueSchema,
  generateInput: (seed) => generateTreeValueInput(seed),
  run(input: TreeValueInput) {
    const t = TreeTracer.fromBst(input.values);
    const { value } = input;
    let parent: string | null = null;
    let cur = t.root;
    t.line(2).say(`Delete ${value}. First find it, tracking its parent.`).note('start');
    t.line(3).pointer('cur', cur);
    while (cur !== null && Number(t.value(cur)) !== value) {
      const cv = Number(t.value(cur));
      t.line(4).say(`${cv} is not ${value}.`).highlightNode([cur], 'compare');
      parent = cur;
      t.line(5).pointer('parent', parent);
      cur = value < cv ? t.left(cur) : t.right(cur);
      t.line(6)
        .say(
          cur
            ? `Go ${value < cv ? 'left' : 'right'} to ${t.value(cur)}.`
            : `No ${value < cv ? 'left' : 'right'} child.`,
        )
        .pointer('cur', cur);
    }
    if (cur === null) {
      t.line(8)
        .say(`${value} is not in the tree. Nothing to delete.`)
        .highlightNode(t.ids(), 'error');
      return t.finish();
    }
    t.line(4).say(`Found ${value}.`).highlightNode([cur], 'swap');
    if (t.left(cur) !== null && t.right(cur) !== null) {
      t.line(9)
        .say(
          'It has two children. Replace its value with the in-order successor: the smallest value in the right subtree.',
        )
        .note('two children');
      let succParent = cur;
      let succ = t.right(cur);
      if (succ === null) throw new Error('unreachable: right child checked above');
      t.line(11)
        .say(`Start at the right child (${t.value(succ)}).`)
        .pointer('succ', succ);
      while (t.left(succ) !== null) {
        succParent = succ;
        const left = t.left(succ);
        if (left === null) break;
        succ = left;
        t.line(12)
          .say(`Keep going left to ${t.value(succ)}.`)
          .pointer('succ', succ);
      }
      t.line(13)
        .say(`Copy ${t.value(succ)} into the node that held ${value}.`)
        .setNodeValue(cur, t.value(succ));
      t.highlightNode([cur], 'sorted');
      parent = succParent;
      t.line(14).pointer('parent', parent);
      cur = succ;
      t.line(15)
        .say(`Now remove the successor node instead; it has no left child.`)
        .pointer('cur', cur);
      t.pointer('succ', null);
      t.highlightNode([cur], 'swap');
    }
    const child = t.left(cur) ?? t.right(cur);
    t.line(17)
      .say(
        child
          ? `Its only child (${t.value(child)}) takes its place.`
          : 'It is a leaf, so nothing takes its place.',
      )
      .note('child');
    if (parent === null) {
      t.line(18)
        .say(
          child
            ? 'It was the root, so the child becomes the new root.'
            : 'It was the only node; the tree becomes empty.',
        )
        .setRoot(child);
    } else if (t.left(parent) === cur) {
      t.line(19)
        .say(`Attach ${child ? t.value(child) : 'null'} as the left child of ${t.value(parent)}.`)
        .setChild(parent, 'left', child);
    } else {
      t.line(19)
        .say(`Attach ${child ? t.value(child) : 'null'} as the right child of ${t.value(parent)}.`)
        .setChild(parent, 'right', child);
    }
    t.pointer('cur', null);
    t.pointer('parent', null);
    t.line(20)
      .say(
        `Remove the node. In-order is now ${t
          .inorderValues()
          .filter((v, i, a) => !(v === value && a.indexOf(v) !== i))
          .join(', ')}.`,
      )
      .deleteNode(cur);
    t.auxiliary('in-order', 'array', t.inorderValues());
    return t.finish();
  },
});
