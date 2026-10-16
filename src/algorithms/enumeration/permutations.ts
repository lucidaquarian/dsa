import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { emptyTree, layoutCalls, type CallNode } from './layout';
import type { EnumerationInput } from './subsets';

const source = `function permutations(values: number[]): number[][] {
  const out: number[][] = [];
  const used = new Set<number>();
  function go(chosen: number[]): void {
    if (chosen.length === values.length) { out.push([...chosen]); return; }
    for (const v of values) {
      if (used.has(v)) continue;                 // each value is used once per arrangement
      used.add(v);
      go([...chosen, v]);                        // one branch per value still free
      used.delete(v);
    }
  }
  go([]);
  return out;
}
`;

/** The whole tree up front, so every call knows where it will be drawn before it is reached. */
function plan(values: readonly number[]): CallNode[] {
  const nodes: CallNode[] = [];
  let next = 0;
  const walk = (chosen: number[], parent: string | null): void => {
    const id = `c${String(next++)}`;
    nodes.push({
      id,
      label: chosen.length === 0 ? '·' : chosen.join(''),
      depth: chosen.length,
      parent,
      leaf: chosen.length === values.length,
    });
    if (chosen.length === values.length) return;
    for (const value of values) {
      if (chosen.includes(value)) continue;
      walk([...chosen, value], id);
    }
  };
  walk([], null);
  return nodes;
}

export const permutationsEnumeration = defineAlgorithm({
  id: 'permutations-enumeration',
  name: 'All permutations',
  category: 'backtracking',
  structure: 'graph',
  complexity: { time: { best: 'O(n!)', average: 'O(n!)', worst: 'O(n!)' }, space: 'O(n)' },
  tags: ['recursion', 'enumeration', 'recursion-tree'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (distinct)',
        // Four values means twenty-four leaves, which is more than the drawing has room for.
        size: { min: 2, max: 3, default: 3 },
        range: [1, 9],
      },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    const values: number[] = [];
    while (values.length < 3) {
      const value = rng.int(1, 9);
      if (!values.includes(value)) values.push(value);
    }
    return { values };
  },
  run(input: EnumerationInput) {
    const values = [...new Set(input.values)].slice(0, 3);
    const nodes = plan(values);
    const position = layoutCalls(nodes);
    const t = GraphTracer.fromSpec(emptyTree);
    const output: string[] = [];
    let edges = 0;

    t.line(4).say(
      `An arrangement is built one place at a time. The first place can hold any of the ` +
        `${plural(values.length, 'value')}, the second any of the ones left, and so on — so the ` +
        'tree narrows as it deepens, and its leaves are the arrangements. Nothing is rejected: ' +
        'every path down uses each value exactly once by construction.',
    );
    t.auxiliary('orders', 'set', []);

    let index = 0;
    const walk = (chosen: number[]): void => {
      const node = nodes[index++];
      if (!node) return;
      const written = chosen.length === 0 ? '(nothing yet)' : chosen.join(' ');
      t.addNode(node.id, node.label, position.get(node.id) ?? { x: 0.5, y: 0.5 });
      if (node.parent !== null) t.addEdge(`e${String(edges++)}`, node.parent, node.id);

      const free = values.filter((v) => !chosen.includes(v));
      if (free.length === 0) {
        output.push(chosen.join(' '));
        t.line(5)
          .say(`Every place is filled: ${written} is one arrangement.`)
          .highlightNode([node.id], 'found');
        t.auxiliary('orders', 'set', [...output]);
        t.visit(node.id);
        return;
      }
      t.line(6)
        .say(
          `${chosen.length === 0 ? 'Nothing chosen yet' : `Chosen so far: ${written}`}. ` +
            `${plural(free.length, 'value')} left (${free.join(', ')}), so this call branches ` +
            `${plural(free.length, 'way')}.`,
        )
        .highlightNode([node.id], 'active');
      t.visit(node.id);
      for (const value of values) {
        if (chosen.includes(value)) continue;
        /**
         * The phases, and the only loop on the page that has any: the root runs once per value
         * that can go first, and each pass of it is a contiguous block of the run containing
         * every arrangement beginning with that value. Deeper calls are not phases — they are
         * the same step again, one level down — so the note is emitted at the root only, where
         * the run really does divide into n equal parts a reader can scrub between.
         */
        if (chosen.length === 0 && values.length > 1) {
          t.line(6)
            .say(
              `The first place takes ${String(value)}: every arrangement beginning with it comes ` +
                'next, and none of them can appear anywhere else in the walk.',
            )
            .phase(`first ${String(value)}`);
        }
        walk([...chosen, value]);
      }
    };
    walk([]);

    t.highlightNode([], 'active');
    const factorial = values.reduce((total, _, i) => total * (i + 1), 1);
    t.line(14)
      .say(
        `${plural(output.length, 'arrangement')}, which is ${String(values.length)} factorial, ` +
          `from ${plural(nodes.length, 'call')}. The branching factor falls by one at every ` +
          'level, and that product is where the factorial comes from — not from anything the ' +
          `code does explicitly.${output.length === factorial ? '' : ' (Duplicate values would change that.)'}`,
      )
      .note('done');
    return t.finish();
  },
});
