import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import type { NodeValue } from '@/engine/trace';
import { generateTraversalInput, traversalSchema, type TraversalInput } from './input';

const source = `function inorder(n: Node | null, out: number[]): void {
  if (n === null) return;
  inorder(n.left, out);
  out.push(n.value);
  inorder(n.right, out);
}
function preorder(n: Node | null, out: number[]): void {
  if (n === null) return;
  out.push(n.value);
  preorder(n.left, out);
  preorder(n.right, out);
}
function postorder(n: Node | null, out: number[]): void {
  if (n === null) return;
  postorder(n.left, out);
  postorder(n.right, out);
  out.push(n.value);
}
function levelorder(root: Node | null, out: number[]): void {
  const queue = root ? [root] : [];
  while (queue.length > 0) {
    const n = queue.shift()!;
    out.push(n.value);
    if (n.left) queue.push(n.left);
    if (n.right) queue.push(n.right);
  }
}
`;

const LINES = {
  inorder: { base: 2, left: 3, visit: 4, right: 5 },
  preorder: { base: 8, visit: 9, left: 10, right: 11 },
  postorder: { base: 14, left: 15, right: 16, visit: 17 },
} as const;

export const bstTraversal = defineAlgorithm({
  id: 'bst-traversal',
  name: 'Tree traversals',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    // The three recursive orders hold one frame per level; level order holds a queue as wide as
    // the widest level, which is half the nodes in a complete tree and unrelated to the height.
    space: 'O(h), O(n) level order',
  },
  tags: ['traversal', 'recursion', 'queue'],
  source: { ts: source },
  inputSchema: traversalSchema,
  generateInput: (seed) => generateTraversalInput(seed),
  run(input: TraversalInput) {
    const t = TreeTracer.fromBst(input.values);
    const out: NodeValue[] = [];
    const order = input.order;
    t.auxiliary('order', 'array', out.slice());

    const record = (id: string, line: number) => {
      out.push(t.value(id));
      t.line(line)
        .say(`Output ${t.value(id)}.`)
        .visit(id);
      t.auxiliary('order', 'array', out.slice());
    };

    if (order === 'levelorder') {
      const queue: string[] = t.root ? [t.root] : [];
      t.line(20)
        .say(
          t.root ? `Start with the root (${t.value(t.root)}) in the queue.` : 'The tree is empty.',
        )
        .auxiliary(
          'queue',
          'array',
          queue.map((id) => t.value(id)),
        );
      while (queue.length > 0) {
        const id = queue.shift();
        if (id === undefined) break;
        t.line(22)
          .say(`Dequeue ${t.value(id)}.`)
          .pointer('n', id);
        t.auxiliary(
          'queue',
          'array',
          queue.map((q) => t.value(q)),
        );
        record(id, 23);
        const left = t.left(id);
        const right = t.right(id);
        if (left) {
          queue.push(left);
          t.line(24)
            .say(`Enqueue its left child ${t.value(left)}.`)
            .auxiliary(
              'queue',
              'array',
              queue.map((q) => t.value(q)),
            );
        }
        if (right) {
          queue.push(right);
          t.line(25)
            .say(`Enqueue its right child ${t.value(right)}.`)
            .auxiliary(
              'queue',
              'array',
              queue.map((q) => t.value(q)),
            );
        }
      }
      t.pointer('n', null);
      t.line(21)
        .say(`Queue empty. Level order: ${out.join(', ')}.`)
        .note('done');
      return t.finish();
    }

    const lines = LINES[order];
    const walk = (id: string | null, from: string | null) => {
      if (id === null) {
        t.line(lines.base).say('Empty slot; return.').note('null');
        if (from) t.pointer('n', from);
        return;
      }
      t.line(lines.base)
        .say(`At ${t.value(id)}.`)
        .pointer('n', id);
      const steps: ('left' | 'visit' | 'right')[] =
        order === 'inorder'
          ? ['left', 'visit', 'right']
          : order === 'preorder'
            ? ['visit', 'left', 'right']
            : ['left', 'right', 'visit'];
      for (const step of steps) {
        if (step === 'visit') {
          record(id, lines.visit);
        } else {
          const child = t.child(id, step);
          t.line(lines[step])
            .say(
              child ? `Recurse ${step} into ${t.value(child)}.` : `Recurse ${step}: nothing there.`,
            )
            .note(step);
          walk(child, id);
          if (child)
            t.line(lines[step])
              .say(`Back at ${t.value(id)}.`)
              .pointer('n', id);
        }
      }
    };
    walk(t.root, null);
    t.pointer('n', null);
    t.line(lines.visit)
      .say(`Done. ${order}: ${out.join(', ')}.`)
      .note('done');
    return t.finish();
  },
});
