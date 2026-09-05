import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { plural } from '@/engine/describe';
import { generateTreeInput, treeSchema, type TreeInput } from './input';

const source = `function measure(n: Node | null): { height: number; size: number } {
  if (n === null) return { height: -1, size: 0 };
  const left = measure(n.left);
  const right = measure(n.right);
  const height = 1 + Math.max(left.height, right.height);
  const size = 1 + left.size + right.size;
  return { height, size };
}
`;

export const treeMeasure = defineAlgorithm({
  id: 'tree-measure',
  name: 'Tree height and size',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(h)' },
  tags: ['recursion', 'postorder', 'measurement'],
  source: { ts: source },
  inputSchema: treeSchema,
  generateInput: (seed) => generateTreeInput(seed),
  run(input: TreeInput) {
    const t = TreeTracer.fromBst(input.values);
    let returns = 0;
    const report = () => {
      t.auxiliary('walk', 'map', { returns });
    };
    report();

    const measure = (id: string | null, side: string): { height: number; size: number } => {
      if (id === null) {
        returns++;
        t.line(2)
          .say(`No ${side} child: height −1, size 0 for the slot that is not there.`)
          .note('empty');
        report();
        return { height: -1, size: 0 };
      }
      t.line(1)
        .say(`At ${t.value(id)}. Its own numbers wait for both children.`)
        .pointer('n', id);
      const left = measure(t.left(id), 'left');
      t.line(3)
        .say(`Left of ${t.value(id)} came back: height ${left.height}, size ${left.size}.`)
        .pointer('n', id);
      const right = measure(t.right(id), 'right');
      t.line(4)
        .say(`Right of ${t.value(id)} came back: height ${right.height}, size ${right.size}.`)
        .pointer('n', id);

      const height = 1 + Math.max(left.height, right.height);
      const size = 1 + left.size + right.size;
      t.line(5)
        .say(
          `Height of ${t.value(id)} is one more than the taller child: 1 + ${Math.max(
            left.height,
            right.height,
          )} = ${height}.`,
        )
        .setNodeMeta(id, 'h', height);
      t.line(6)
        .say(`Size is itself plus both children: 1 + ${left.size} + ${right.size} = ${size}.`)
        .setNodeMeta(id, 'n', size);
      returns++;
      t.line(7).say(`Hand height ${height} and size ${size} back up.`).visit(id);
      report();
      return { height, size };
    };

    const whole = measure(t.root, 'root');
    t.pointer('n', null);
    t.line(7)
      .say(
        t.root === null
          ? 'Nothing to measure: an empty tree has height −1 and size 0.'
          : `${plural(whole.size, 'node')}, and the longest way down is ` +
              `${plural(whole.height, 'edge')}. The walk returned ${plural(returns, 'time')}: once ` +
              `per node and once per empty slot, which is why one pass is enough for both numbers.`,
      )
      .note('done');
    return t.finish();
  },
});
