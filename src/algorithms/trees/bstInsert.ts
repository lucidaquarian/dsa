import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generateTreeInput, treeSchema, type TreeInput } from './input';

const source = `function insert(root: Node | null, value: number): Node {
  if (root === null) return new Node(value);
  let cur = root;
  for (;;) {
    if (value < cur.value) {
      if (cur.left === null) { cur.left = new Node(value); break; }
      cur = cur.left;
    } else {
      if (cur.right === null) { cur.right = new Node(value); break; }
      cur = cur.right;
    }
  }
  return root;
}
`;

export const bstInsert = defineAlgorithm({
  id: 'bst-insert',
  name: 'BST insert',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['binary-search-tree', 'mutation'],
  source: { ts: source },
  inputSchema: treeSchema,
  generateInput: (seed) => generateTreeInput(seed),
  run(input: TreeInput) {
    const t = TreeTracer.empty({ showNullSlots: true });
    for (const value of input.values) {
      const node = t.createNode(value);
      if (t.root === null) {
        t.line(2).say(`The tree is empty, so ${value} becomes the root.`).setRoot(node);
        t.highlightNode([node], 'sorted');
        continue;
      }
      t.line(1)
        .say(`Insert ${value}: start at the root and walk down.`)
        .highlightNode([node], 'active');
      let cur = t.root;
      t.line(3).pointer('cur', cur);
      for (;;) {
        const cv = Number(t.value(cur));
        t.line(5).say(`Is ${value} smaller than ${cv}?`).highlightNode([cur], 'compare');
        if (value < cv) {
          const left = t.left(cur);
          if (left === null) {
            t.line(6)
              .say(`Yes, and the left slot is empty. Attach ${value} as the left child of ${cv}.`)
              .setChild(cur, 'left', node);
            break;
          }
          t.line(7)
            .say(`Yes. Go left to ${t.value(left)}.`)
            .pointer('cur', left);
          cur = left;
        } else {
          const right = t.right(cur);
          if (right === null) {
            t.line(9)
              .say(`No, and the right slot is empty. Attach ${value} as the right child of ${cv}.`)
              .setChild(cur, 'right', node);
            break;
          }
          t.line(10)
            .say(`No. Go right to ${t.value(right)}.`)
            .pointer('cur', right);
          cur = right;
        }
      }
      t.pointer('cur', null);
      t.highlightNode([], 'compare');
      t.line(13).say(`${value} is in place.`).highlightNode(t.ids(), 'sorted');
    }
    t.line(13)
      .say(`All ${input.values.length} values inserted. In-order: ${t.inorderValues().join(', ')}.`)
      .auxiliary('in-order', 'array', t.inorderValues());
    return t.finish();
  },
});
