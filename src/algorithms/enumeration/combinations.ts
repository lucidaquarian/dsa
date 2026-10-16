import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { emptyTree, layoutCalls, type CallNode } from './layout';

const source = `function combinations(values: number[], k: number): number[][] {
  const out: number[][] = [];
  function go(start: number, chosen: number[]): void {
    if (chosen.length === k) { out.push([...chosen]); return; }
    for (let i = start; i < values.length; i++) {
      if (values.length - i < k - chosen.length) break;   // too few left to finish
      go(i + 1, [...chosen, values[i]]);                  // only ever look forwards
    }
  }
  go(0, []);
  return out;
}
`;

export interface CombinationsInput {
  values: number[];
  k: number;
}

interface Planned extends CallNode {
  /** Branches this call did not make because too few values remained. */
  skipped: number;
}

function plan(values: readonly number[], k: number): Planned[] {
  const nodes: Planned[] = [];
  let next = 0;
  const walk = (start: number, chosen: number[], parent: string | null): void => {
    const id = `c${String(next++)}`;
    const node: Planned = {
      id,
      label: chosen.length === 0 ? '·' : chosen.join(''),
      depth: chosen.length,
      parent,
      leaf: chosen.length === k,
      skipped: 0,
    };
    nodes.push(node);
    if (chosen.length === k) return;
    const children: number[] = [];
    for (let i = start; i < values.length; i++) {
      if (values.length - i < k - chosen.length) {
        node.skipped = values.length - i;
        break;
      }
      children.push(i);
    }
    for (const i of children) walk(i + 1, [...chosen, values[i] ?? 0], id);
  };
  walk(0, [], null);
  return nodes;
}

export const combinationsEnumeration = defineAlgorithm({
  id: 'combinations-enumeration',
  name: 'All combinations',
  category: 'backtracking',
  structure: 'graph',
  complexity: {
    time: { best: 'O(k·C(n,k))', average: 'O(k·C(n,k))', worst: 'O(k·C(n,k))' },
    space: 'O(k)',
  },
  tags: ['recursion', 'enumeration', 'pruning', 'recursion-tree'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (distinct)',
        size: { min: 2, max: 5, default: 5 },
        range: [1, 9],
      },
      { kind: 'int', key: 'k', label: 'How many to choose', range: [1, 5], default: 3 },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    const values: number[] = [];
    while (values.length < 5) {
      const value = rng.int(1, 9);
      if (!values.includes(value)) values.push(value);
    }
    values.sort((a, b) => a - b);
    // k of 2 or 3 out of five: enough leaves to be interesting, few enough to draw, and always
    // some branch that has to be abandoned for want of values.
    return { values, k: rng.int(2, 3) };
  },
  run(input: CombinationsInput) {
    const values = [...new Set(input.values)].slice(0, 5).sort((a, b) => a - b);
    const k = Math.max(1, Math.min(values.length, Math.round(input.k)));
    const nodes = plan(values, k);
    const position = layoutCalls(nodes);
    const t = GraphTracer.fromSpec(emptyTree);
    const output: string[] = [];
    let edges = 0;
    let skipped = 0;

    t.line(3).say(
      `Choosing ${String(k)} of ${plural(values.length, 'value')}, where order does not matter. ` +
        'Ordering the values and only ever looking forwards is what makes it not matter: each ' +
        'combination is reached exactly once, in increasing order, so no duplicates arise to ' +
        'be filtered out afterwards.',
    );
    t.auxiliary('combinations', 'set', []);

    let index = 0;
    const walk = (start: number, chosen: number[]): void => {
      const node = nodes[index++];
      if (!node) return;
      const written = chosen.length === 0 ? '(nothing yet)' : chosen.join(', ');
      t.addNode(node.id, node.label, position.get(node.id) ?? { x: 0.5, y: 0.5 });
      if (node.parent !== null) t.addEdge(`e${String(edges++)}`, node.parent, node.id);

      if (chosen.length === k) {
        output.push(`{${chosen.join(', ')}}`);
        t.line(4)
          .say(`${String(k)} chosen: {${written}} is one combination.`)
          .highlightNode([node.id], 'found');
        t.auxiliary('combinations', 'set', [...output]);
        t.visit(node.id);
        return;
      }

      const children: number[] = [];
      for (let i = start; i < values.length; i++) {
        if (values.length - i < k - chosen.length) break;
        children.push(i);
      }
      if (node.skipped > 0) {
        skipped += node.skipped;
        t.line(6)
          .say(
            `${chosen.length === 0 ? 'Nothing chosen yet' : `Chosen so far: ${written}`}, and ` +
              `${String(k - chosen.length)} still to pick. Starting from the last ` +
              `${plural(node.skipped, 'value')} would leave too few behind to finish, so those ` +
              'branches are never entered.',
          )
          .highlightNode([node.id], 'compare');
      } else {
        t.line(5)
          .say(
            `${chosen.length === 0 ? 'Nothing chosen yet' : `Chosen so far: ${written}`}. Try each ` +
              'value after the last one taken.',
          )
          .highlightNode([node.id], 'active');
      }
      t.visit(node.id);
      for (const i of children) {
        /**
         * The phases: the root's loop runs once per value that can be taken first, and each
         * pass of it holds every combination starting with that value — a contiguous block of
         * the run, in increasing order, with nothing of it anywhere else. Deeper calls repeat
         * the same step one level down and are not phases, so the note is emitted at the root
         * only. There are n − k + 1 of them, which is one when k = n: a single block is not a
         * structure, and the guard leaves that axis plain.
         */
        if (chosen.length === 0 && children.length > 1) {
          t.line(5)
            .say(
              `The first pick is ${String(values[i] ?? 0)}: every combination starting with it ` +
                'comes next, and the values before it are never looked at again.',
            )
            .phase(`first ${String(values[i] ?? 0)}`);
        }
        walk(i + 1, [...chosen, values[i] ?? 0]);
      }
    };
    walk(0, []);

    t.highlightNode([], 'active');
    t.highlightNode([], 'compare');
    t.line(11)
      .say(
        `${plural(output.length, 'combination')}, which is ${String(values.length)} choose ` +
          `${String(k)}, from ${plural(nodes.length, 'call')}. ${plural(skipped, 'branch', 'branches')} ` +
          'were never entered because too few values remained to finish — the one place this ' +
          'page prunes, and the reason the tree is narrower on the right than on the left.',
      )
      .note('done');
    return t.finish();
  },
});
