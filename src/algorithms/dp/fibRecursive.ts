import { defineAlgorithm } from '@/engine/registry';
import { fibTracer, grid, tree } from './fibShared';
import { generateN, nSchema, type NInput } from './input';

const source = `function fib(n: number): number {
  if (n <= 1) return n;
  return fib(n - 1) + fib(n - 2);
}
`;

export const fibRecursive = defineAlgorithm({
  id: 'fibonacci-recursive',
  name: 'Fibonacci: naive recursion',
  category: 'dp',
  structure: 'composite',
  complexity: { time: { best: 'O(2ⁿ)', average: 'O(φⁿ)', worst: 'O(2ⁿ)' }, space: 'O(n)' },
  tags: ['top-down', 'recursion-tree', 'overlapping-subproblems', 'exponential'],
  source: { ts: source },
  inputSchema: nSchema(7, 6),
  generateInput: (seed) => generateN(seed, 4, 6),
  run(input: NInput) {
    const n = input.n;
    const t = fibTracer(n, 'calls');
    const calls: number[] = Array.from({ length: n + 1 }, () => 0);
    let total = 0;
    let nextId = 0;
    const call = (k: number, parent: string | null, side: 'left' | 'right'): number => {
      const id = `c${nextId++}`;
      calls[k] = (calls[k] ?? 0) + 1;
      total++;
      t.line(1)
        .say(
          `fib(${k}) is called${parent ? ` from ${parent === 'c0' ? `fib(${n})` : 'its parent'}` : ''}. Calls so far: ${total}.`,
        )
        .panels(
          tree({ type: 'createNode', id, value: k }),
          ...(parent
            ? [tree({ type: 'setChild', parent, side, child: id })]
            : [tree({ type: 'setRoot', id })]),
          tree({ type: 'pointer', name: 'call', id }),
          grid({ type: 'setCell', row: 0, col: k, value: calls[k] ?? 0 }),
          grid({ type: 'highlightCell', cells: [[0, k]], style: 'active' }),
        );
      if (k <= 1) {
        t.line(2)
          .say(`fib(${k}) is a base case: return ${k}.`)
          .panels(tree({ type: 'visit', id }));
        return k;
      }
      const a = call(k - 1, id, 'left');
      const b = call(k - 2, id, 'right');
      t.line(3)
        .say(`fib(${k}) = fib(${k - 1}) + fib(${k - 2}) = ${a} + ${b} = ${a + b}.`)
        .panels(
          tree({ type: 'setNodeMeta', id, key: 'fib', value: a + b }),
          tree({ type: 'visit', id }),
          tree({ type: 'pointer', name: 'call', id }),
        );
      return a + b;
    };
    const result = call(n, null, 'left');
    const repeated = calls.filter((c) => c > 1).length;
    t.line(3)
      .say(
        `fib(${n}) = ${result} after ${total} call${total === 1 ? '' : 's'}. ${
          repeated === 0
            ? 'No subproblem was solved twice at this size; try a larger n to see the repeats.'
            : `${repeated} of the ${n + 1} subproblems ${repeated === 1 ? 'was' : 'were'} solved more than once; memoization removes those repeats.`
        }`,
      )
      .panels(
        tree({ type: 'pointer', name: 'call', id: null }),
        grid({ type: 'highlightCell', cells: [], style: 'active' }),
        grid({
          type: 'highlightCell',
          cells: calls.flatMap((c, k) => (c > 1 ? [[0, k] as [number, number]] : [])),
          style: 'error',
        }),
      );
    t.auxiliary('result', 'map', { n, fib: result, calls: total });
    return t.finish();
  },
});
