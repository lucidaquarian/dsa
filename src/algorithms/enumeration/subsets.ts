import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { emptyTree, layoutCalls, type CallNode } from './layout';

const source = `function subsets(values: number[]): number[][] {
  const out: number[][] = [];
  function go(i: number, chosen: number[]): void {
    if (i === values.length) { out.push([...chosen]); return; }  // one whole decision made
    chosen.push(values[i]);
    go(i + 1, chosen);                          // branch one: values[i] is in
    chosen.pop();
    go(i + 1, chosen);                          // branch two: values[i] is out
  }
  go(0, []);
  return out;
}
`;

export interface EnumerationInput {
  values: number[];
}

/** The whole tree up front, so every call knows where it will be drawn before it is reached. */
function plan(values: readonly number[]): CallNode[] {
  const nodes: CallNode[] = [];
  let next = 0;
  const walk = (i: number, chosen: number[], parent: string | null, depth: number): void => {
    const id = `c${String(next++)}`;
    nodes.push({
      // Compact on purpose: a node circle holds about four characters, and a recursion tree of
      // sixteen leaves has no room for braces and commas. The output list spells them properly.
      id,
      label: chosen.length === 0 ? '·' : chosen.join(''),
      depth,
      parent,
      leaf: i === values.length,
    });
    if (i === values.length) return;
    walk(i + 1, [...chosen, values[i] ?? 0], id, depth + 1);
    walk(i + 1, chosen, id, depth + 1);
  };
  walk(0, [], null, 0);
  return nodes;
}

export const subsetsEnumeration = defineAlgorithm({
  id: 'subsets-enumeration',
  name: 'All subsets',
  category: 'backtracking',
  structure: 'graph',
  complexity: { time: { best: 'O(2^n)', average: 'O(2^n)', worst: 'O(2^n)' }, space: 'O(n)' },
  tags: ['recursion', 'enumeration', 'recursion-tree'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 1, max: 4, default: 4 },
        range: [1, 9],
      },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    const size = rng.int(3, 4);
    const values: number[] = [];
    // Distinct, so a repeated subset in the output is a bug rather than an accident of input.
    while (values.length < size) {
      const value = rng.int(1, 9);
      if (!values.includes(value)) values.push(value);
    }
    return { values };
  },
  run(input: EnumerationInput) {
    const values = input.values.slice(0, 4);
    const nodes = plan(values);
    const position = layoutCalls(nodes);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const t = GraphTracer.fromSpec(emptyTree);
    const output: string[] = [];
    let edges = 0;

    t.line(2).say(
      `Each of the ${plural(values.length, 'value')} is either in a subset or out of it, and the ` +
        'two choices are independent. Asking them one at a time gives a binary tree whose ' +
        'leaves are every possible answer — nothing here is ever rejected, because every ' +
        'combination of yes and no is a subset.',
    );
    t.auxiliary('subsets', 'set', []);

    const add = (id: string): void => {
      const node = byId.get(id);
      if (!node) return;
      t.addNode(id, node.label, position.get(id) ?? { x: 0.5, y: 0.5 });
      if (node.parent !== null) t.addEdge(`e${String(edges++)}`, node.parent, id);
    };

    let index = 0;
    const walk = (i: number, chosen: number[]): void => {
      const node = nodes[index++];
      if (!node) return;
      const written = chosen.length === 0 ? '{ }' : `{${chosen.join(', ')}}`;
      add(node.id);
      t.line(i === values.length ? 4 : 3)
        .say(
          i === values.length
            ? `Every value has been decided: ${written} is one subset, and it goes on the list.`
            : `Chosen so far: ${written}. Now decide about ${String(values[i] ?? 0)}.`,
        )
        .highlightNode([node.id], i === values.length ? 'found' : 'active');
      if (i === values.length) {
        output.push(written);
        t.auxiliary('subsets', 'set', [...output]);
        t.visit(node.id);
        return;
      }
      t.visit(node.id);
      /**
       * The phases. The root asks one question and gets two answers, so the run falls into two
       * contiguous blocks of exactly equal size at every size the schema allows — every subset
       * holding the first value, then every subset without it — and nothing of either block
       * appears anywhere else in the walk. Deeper calls repeat the same step one level down and
       * are not phases, so the notes are emitted at the root only.
       *
       * The guard is `i === 0` rather than `chosen.length === 0`: the branch that leaves a value
       * out keeps `chosen` empty, so the all-excluded path down the right-hand side of the tree
       * is still empty-handed at every level, and that guard would fire once per level instead
       * of once.
       */
      if (i === 0) {
        t.line(6)
          .say(
            `First branch: ${String(values[0] ?? 0)} is in. Every subset that holds it comes ` +
              'next, and none of them turns up again in the other half.',
          )
          .phase(`with ${String(values[0] ?? 0)}`);
      }
      walk(i + 1, [...chosen, values[i] ?? 0]);
      if (i === 0) {
        t.line(8)
          .say(
            `Second branch: ${String(values[0] ?? 0)} is out. What follows is every subset of ` +
              'the rest, and it is exactly as big as the half just finished.',
          )
          .phase(`without ${String(values[0] ?? 0)}`);
      }
      walk(i + 1, chosen);
    };
    walk(0, []);

    t.highlightNode([], 'active');
    t.line(11)
      .say(
        `${plural(output.length, 'subset')} from ${plural(nodes.length, 'call')} — two to the ` +
          `power of ${String(values.length)} answers, and one internal call for every way of ` +
          'deciding a prefix. Every leaf is an answer and no branch is ever cut, which is what ' +
          'makes this enumeration rather than search.',
      )
      .note('done');
    return t.finish();
  },
});
