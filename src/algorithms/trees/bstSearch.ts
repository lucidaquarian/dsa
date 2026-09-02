import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generateTreeValueInput, treeValueSchema, type TreeValueInput } from './input';

const source = `function search(root: Node | null, target: number): Node | null {
  let cur = root;
  while (cur !== null) {
    if (target === cur.value) return cur;
    cur = target < cur.value ? cur.left : cur.right;
  }
  return null;
}
`;

export const bstSearch = defineAlgorithm({
  id: 'bst-search',
  name: 'BST search',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(1)', average: 'O(log n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['binary-search-tree'],
  source: { ts: source },
  inputSchema: treeValueSchema,
  generateInput: (seed) => generateTreeValueInput(seed),
  run(input: TreeValueInput) {
    const t = TreeTracer.fromBst(input.values);
    const target = input.value;
    let cur = t.root;
    t.line(2)
      .say(
        cur ? `Look for ${target}, starting at the root (${t.value(cur)}).` : 'The tree is empty.',
      )
      .pointer('cur', cur);
    while (cur !== null) {
      const cv = Number(t.value(cur));
      t.line(4).say(`Is ${target} equal to ${cv}?`).highlightNode([cur], 'compare');
      if (target === cv) {
        t.pointer('cur', null);
        t.line(4).say(`Yes. Found ${target}.`).highlightNode([cur], 'found');
        return t.finish();
      }
      t.visit(cur);
      const next = target < cv ? t.left(cur) : t.right(cur);
      const dir = target < cv ? 'left' : 'right';
      t.line(5)
        .say(
          next
            ? `${target} is ${target < cv ? 'smaller' : 'larger'}, so go ${dir} to ${t.value(next)}.`
            : `${target} is ${target < cv ? 'smaller' : 'larger'}, but there is no ${dir} child.`,
        )
        .pointer('cur', next);
      cur = next;
    }
    t.line(7)
      .say(`Reached an empty slot; ${target} is not in the tree.`)
      .highlightNode(t.ids(), 'error');
    return t.finish();
  },
});
