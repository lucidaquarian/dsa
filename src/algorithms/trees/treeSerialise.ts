import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';
import { generateTreeInput, treeSchema, type TreeInput } from './input';

const source = `function serialise(n: Node | null, out: string[]): void {
  if (n === null) { out.push('#'); return; }
  out.push(String(n.value));
  serialise(n.left, out);
  serialise(n.right, out);
}
function deserialise(tokens: string[]): Node | null {
  const token = tokens.shift();
  if (token === undefined || token === '#') return null;
  const n = { value: Number(token), left: null, right: null };
  n.left = deserialise(tokens);
  n.right = deserialise(tokens);
  return n;
}
`;

export const treeSerialise = defineAlgorithm({
  id: 'tree-serialise',
  name: 'Serialise and rebuild a tree',
  category: 'tree',
  structure: 'tree',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['recursion', 'preorder', 'encoding'],
  source: { ts: source },
  inputSchema: treeSchema,
  generateInput: (seed) => generateTreeInput(seed),
  run(input: TreeInput) {
    const t = TreeTracer.fromBst(input.values);
    const tokens: string[] = [];
    const show = () => {
      t.auxiliary('tokens', 'array', tokens.slice());
    };
    show();

    const serialise = (id: string | null, side: string): void => {
      if (id === null) {
        tokens.push('#');
        t.line(2).say(`No ${side} child. Write # so the gap is written down too.`).note('empty');
        show();
        return;
      }
      tokens.push(String(t.value(id)));
      t.line(3)
        .say(`Write ${t.value(id)} — the node comes before both of its subtrees.`)
        .visit(id);
      t.pointer('n', id);
      show();
      serialise(t.left(id), 'left');
      serialise(t.right(id), 'right');
    };

    serialise(t.root, 'root');
    t.pointer('n', null);
    const text = tokens.join(' ');
    const marks = tokens.filter((tok) => tok === '#').length;
    t.line(5)
      .say(
        `The whole tree is now ${plural(tokens.length, 'token')}: ${text}. ` +
          `${plural(marks, 'gap')} written as #, which is what makes the string unambiguous — ` +
          `preorder on its own does not say where a subtree stops.`,
      )
      .note('written');

    // Everything goes, so what comes back can only have come from the string. Children are cut
    // before the nodes are removed: a delete that left a parent pointing at a gone node would be
    // a broken tree rather than an empty one.
    const doomed = t.ids();
    for (const id of doomed) {
      t.setChild(id, 'left', null);
      t.setChild(id, 'right', null);
    }
    t.setRoot(null);
    t.line(7).say(`Throw the tree away. All that is left is the string: ${text}.`).note('cleared');
    for (const id of doomed) t.deleteNode(id);

    const queue = tokens.slice();
    let read = 0;
    const deserialise = (side: string): string | null => {
      const token = queue.shift();
      read++;
      t.auxiliary('tokens', 'array', queue.slice());
      if (token === undefined || token === '#') {
        t.line(9)
          .say(`Read ${token ?? 'nothing'}: the ${side} is empty, so return without building.`)
          .note('empty');
        return null;
      }
      const id = t.createNode(Number(token));
      t.line(10)
        .say(`Read ${token}: make the node, then fill its children from what comes next.`)
        .pointer('n', id);
      if (t.root === null) t.setRoot(id);
      const left = deserialise('left');
      if (left !== null) {
        t.setChild(id, 'left', left);
        t.line(11)
          .say(`Hang ${t.value(left)} under ${t.value(id)} on the left.`)
          .pointer('n', id);
      }
      const right = deserialise('right');
      if (right !== null) {
        t.setChild(id, 'right', right);
        t.line(12)
          .say(`Hang ${t.value(right)} under ${t.value(id)} on the right.`)
          .pointer('n', id);
      }
      t.line(13)
        .say(`${t.value(id)} and everything below it is rebuilt.`)
        .visit(id);
      return id;
    };

    const root = deserialise('root');
    t.pointer('n', null);
    t.line(13)
      .say(
        root === null
          ? 'The string was a single #, so the tree that comes back is empty — as it should be.'
          : `Rebuilt from ${plural(read, 'token')} in one left-to-right pass, and reading the ` +
              `tree left to right gives ${t.inorderValues().join(', ')} again.`,
      )
      .note('done');
    return t.finish();
  },
});
