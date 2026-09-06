import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { cartesianSchema, generateCartesianInput, type CartesianInput } from './variantInput';

const source = `function build(a: number[]): Node | null {
  const stack: Node[] = [];              // the right spine, values decreasing upwards
  let root: Node | null = null;
  for (const x of a) {
    let last: Node | null = null;
    while (stack.length > 0 && stack[stack.length - 1].value < x) last = stack.pop();
    const node: Node = { value: x, left: null, right: null };
    if (stack.length > 0) stack[stack.length - 1].right = node;
    else root = node;
    node.left = last;                    // everything x outranked, still in order
    stack.push(node);
  }
  return root;
}
`;

export const cartesianTree = defineAlgorithm({
  id: 'cartesian-tree',
  name: 'Cartesian tree (monotonic stack build)',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['monotonic stack', 'treap', 'amortised', 'linear'],
  source: { ts: source },
  inputSchema: cartesianSchema,
  generateInput: (seed) => generateCartesianInput(seed),
  run(input: CartesianInput) {
    const t = TreeTracer.empty();
    const values = input.values.slice();
    if (values.length === 0) {
      t.line(2).say('The sequence is empty, so there is no tree to build.').note('empty');
      return t.finish();
    }

    const valueOf = (id: string): number => Number(t.value(id));
    /** Ids on the right spine, bottom (the root) first. Values decrease towards the top. */
    const stack: string[] = [];
    const spine = (): number[] => stack.map(valueOf);
    let pops = 0;
    let pushes = 0;

    t.line(2)
      .say(
        'A Cartesian tree reads back as the sequence in order, while every parent holds a ' +
          'larger value than its children. Only the right spine of the tree built so far can ' +
          'ever gain a new node, so that spine is the whole state this build needs.',
      )
      .auxiliary('spine', 'stack', []);

    for (const x of values) {
      t.line(4)
        .say(
          `Read ${x}. It belongs to the right of everything already placed, so it can only ` +
            'enter along the spine.',
        )
        .auxiliary('spine', 'stack', spine());

      let last: string | null = null;
      const lifted: string[] = [];
      while (stack.length > 0) {
        const top = stack[stack.length - 1];
        if (top === undefined || valueOf(top) >= x) break;
        stack.pop();
        last = top;
        lifted.push(top);
        pops += 1;
        // The whole set is re-sent: a highlight group is replaced, never added to.
        t.line(6)
          .say(
            `${valueOf(top)} is smaller than ${x} and sits to its left, so ${x} must end up ` +
              `above it. Pop it: ${plural(lifted.length, 'node')} lifted off the spine so far ` +
              'this step.',
          )
          .highlightNode([...lifted], 'compare');
      }

      t.line(7).say(
        last === null
          ? `Nothing on the spine was smaller than ${x}, so ${x} takes no subtree with it.`
          : `${x} outranked ${plural(lifted.length, 'node')}, and ${valueOf(last)} is the ` +
              'highest of them: that subtree is exactly the part of the sequence between ' +
              `${x} and whatever is left below.`,
      );
      const node = t.createNode(x);
      const below = stack[stack.length - 1];
      t.line(7).highlightNode([node], 'active');
      if (below === undefined) {
        t.line(9)
          .say(`The spine is empty, so ${x} is the new root: nothing read so far outranks it.`)
          .setRoot(node);
      } else {
        t.line(8)
          .say(
            `${valueOf(below)} is still larger than ${x}, so ${x} hangs as its right child — ` +
              'later in the sequence, smaller in value.',
          )
          .setChild(below, 'right', node);
      }
      if (last !== null) {
        t.line(10)
          .say(
            `The lifted subtree becomes ${x}'s left child, which keeps it before ${x} in the ` +
              'in-order walk and below it in value.',
          )
          .setChild(node, 'left', last);
      }
      stack.push(node);
      pushes += 1;
      t.line(11)
        .say(
          `Push ${x}. ${plural(pushes, 'push')} and ${plural(pops, 'pop', 'pops')} so far: every ` +
            'value is pushed once and popped at most once, so the whole build is linear however ' +
            'much a single step pops.',
        )
        .auxiliary('spine', 'stack', spine());
    }

    const root = t.root;
    t.clear();
    t.auxiliary('work', 'map', {
      pushed: pushes,
      popped: pops,
      'links made': t.size() - 1,
    });
    if (root !== null) {
      t.line(13)
        .say(
          `In order the tree reads ${t.inorderValues().join(', ')} — the sequence, unchanged — ` +
            `and ${valueOf(root)}, the largest value, is the root. This is the treap on these ` +
            'values with each value used as its own priority: keys are positions, priorities ' +
            'are the values. Inserting one at a time and rotating would reach the same tree, ' +
            `but the stack reaches it in ${plural(pushes + pops, 'move')} rather than a rotation ` +
            'per level.',
        )
        .highlightNode([root], 'found');
    }
    return t.finish();
  },
});
