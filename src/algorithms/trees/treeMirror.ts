import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generateTreeInput, treeSchema, type TreeInput } from './input';

const source = `function mirror(n: Node | null): void {
  if (n === null) return;
  const left = n.left;
  n.left = n.right;
  n.right = left;
  mirror(n.left);
  mirror(n.right);
}
`;

export const treeMirror = defineAlgorithm({
  id: 'tree-mirror',
  name: 'Mirror a tree',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(h)' },
  tags: ['recursion', 'in-place', 'preorder'],
  source: { ts: source },
  inputSchema: treeSchema,
  generateInput: (seed) => generateTreeInput(seed),
  run(input: TreeInput) {
    const t = TreeTracer.fromBst(input.values);
    const before = t.inorderValues();
    let swaps = 0;
    t.auxiliary('reading', 'array', before.slice());
    t.auxiliary('work', 'map', { swaps });

    const mirror = (id: string | null, side: string): void => {
      if (id === null) {
        t.line(2).say(`No ${side} child; nothing under it to turn round.`).note('empty');
        return;
      }
      const left = t.left(id);
      const right = t.right(id);
      t.line(1)
        .say(`At ${t.value(id)}.`)
        .pointer('n', id);

      if (left === null && right === null) {
        t.line(5)
          .say(`${t.value(id)} is a leaf: swapping two empty slots changes nothing.`)
          .note('leaf');
      } else {
        t.line(3)
          .say(
            `Hold on to the left child (${left === null ? 'nothing' : t.value(left)}) before it ` +
              `is overwritten.`,
          )
          .highlightNode(left === null ? [id] : [id, left], 'compare');
        // Both sides move in one step: setting left first and reading it back afterwards would
        // hand the same subtree to both slots, which is the classic way to lose half a tree.
        t.setChild(id, 'left', right);
        t.line(4)
          .say(`The right child (${right === null ? 'nothing' : t.value(right)}) becomes the left.`)
          .highlightNode(right === null ? [id] : [id, right], 'compare');
        t.setChild(id, 'right', left);
        swaps++;
        t.line(5)
          .say(`The held child becomes the right. ${t.value(id)} has its children turned round.`)
          .visit(id);
        t.auxiliary('work', 'map', { swaps });
      }

      t.line(6)
        .say(`Down the new left of ${t.value(id)}.`)
        .note('left');
      mirror(t.left(id), 'left');
      t.line(7)
        .say(`Down the new right of ${t.value(id)}.`)
        .pointer('n', id);
      mirror(t.right(id), 'right');
    };

    mirror(t.root, 'root');
    t.pointer('n', null);
    t.highlightNode([], 'compare');
    const after = t.inorderValues();
    t.auxiliary('reading', 'array', after.slice());
    t.line(7)
      .say(
        t.root === null
          ? 'An empty tree is its own mirror.'
          : `${plural(swaps, 'swap')}, one per node with a child. Read left to right the tree ` +
              `now says ${after.join(', ')} — the old order backwards, which is what mirroring a ` +
              `search tree does to it.`,
      )
      .note('done');
    return t.finish();
  },
});
