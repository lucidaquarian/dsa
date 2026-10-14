import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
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
  // Exactly 2·F(n+1) − 1 calls, which is Θ(φⁿ): the shape of the recursion tree is fixed by n,
  // so there is no best or worst case to separate. The familiar 2ⁿ is the loose bound that
  // comes from pretending the tree is complete, and it used to sit here as the best case —
  // leaving an average that looked better than the best, which cannot happen.
  complexity: { time: { best: 'O(φⁿ)', average: 'O(φⁿ)', worst: 'O(φⁿ)' }, space: 'O(n)' },
  tags: ['top-down', 'recursion-tree', 'overlapping-subproblems', 'exponential'],
  source: { ts: source },
  inputSchema: nSchema(7, 6),
  generateInput: (seed) => generateN(seed, 4, 6),
  run(input: NInput) {
    // Clamped, not trusted: an input that omits the field is legal (see engine/validate.ts)
    // and `undefined` here reached the recursion and the grid as NaN — `k <= 1` false for
    // ever, one event per call until the engine's ceiling stopped it, ten seconds later.
    const n = clampInt(input.n, 0, 7, 6);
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
