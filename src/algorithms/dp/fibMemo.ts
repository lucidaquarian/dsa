import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { fibTracer, grid, tree } from './fibShared';
import { generateN, nSchema, type NInput } from './input';

const source = `function fib(n: number, memo = new Map<number, number>()): number {
  if (n <= 1) return n;
  if (memo.has(n)) return memo.get(n)!;
  const value = fib(n - 1, memo) + fib(n - 2, memo);
  memo.set(n, value);
  return value;
}
`;

export const fibMemo = defineAlgorithm({
  id: 'fibonacci-memoization',
  name: 'Fibonacci: memoization',
  category: 'dp',
  structure: 'composite',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['top-down', 'memoization', 'recursion-tree', 'cache'],
  source: { ts: source },
  inputSchema: nSchema(12, 8),
  generateInput: (seed) => generateN(seed, 5, 10),
  run(input: NInput) {
    // Clamped, not trusted: an input that omits the field is legal (see engine/validate.ts)
    // and `undefined` here reached the recursion and the grid as NaN — `k <= 1` false for
    // ever, one event per call until the engine's ceiling stopped it, ten seconds later.
    const n = clampInt(input.n, 0, 12, 8);
    const t = fibTracer(n, 'memo');
    const memo = new Map<number, number>();
    const hits: string[] = [];
    let total = 0;
    let nextId = 0;
    const call = (k: number, parent: string | null, side: 'left' | 'right'): number => {
      const id = `c${nextId++}`;
      total++;
      t.line(1)
        .say(`fib(${k}) is called. Calls so far: ${total}.`)
        .panels(
          tree({ type: 'createNode', id, value: k }),
          ...(parent
            ? [tree({ type: 'setChild', parent, side, child: id })]
            : [tree({ type: 'setRoot', id })]),
          tree({ type: 'pointer', name: 'call', id }),
        );
      if (k <= 1) {
        t.line(2)
          .say(`fib(${k}) is a base case: return ${k}.`)
          .panels(
            tree({ type: 'setNodeMeta', id, key: 'fib', value: k }),
            tree({ type: 'visit', id }),
          );
        return k;
      }
      const cached = memo.get(k);
      if (cached !== undefined) {
        hits.push(id);
        t.line(3)
          .say(`memo already holds fib(${k}) = ${cached}. Return it without recursing.`)
          .panels(
            tree({ type: 'setNodeMeta', id, key: 'fib', value: cached }),
            tree({ type: 'highlightNode', ids: [...hits], style: 'found' }),
            grid({ type: 'highlightCell', cells: [[0, k]], style: 'found' }),
          );
        return cached;
      }
      const a = call(k - 1, id, 'left');
      const b = call(k - 2, id, 'right');
      const value = a + b;
      t.line(4)
        .say(`fib(${k}) = ${a} + ${b} = ${value}.`)
        .panels(
          tree({ type: 'setNodeMeta', id, key: 'fib', value }),
          tree({ type: 'visit', id }),
          tree({ type: 'pointer', name: 'call', id }),
        );
      memo.set(k, value);
      t.line(5)
        .say(`Store fib(${k}) = ${value} in the memo.`)
        .panels(
          grid({ type: 'setCell', row: 0, col: k, value }),
          grid({
            type: 'highlightCell',
            cells: [...memo.keys()].map((m) => [0, m]),
            style: 'sorted',
          }),
        );
      return value;
    };
    const result = call(n, null, 'left');
    t.line(6)
      .say(
        total === 1
          ? `fib(${n}) = ${result} is a base case: one call.`
          : `fib(${n}) = ${result} after ${total} calls instead of exponentially many: each subproblem above the base cases is computed once and reused.`,
      )
      .panels(
        tree({ type: 'pointer', name: 'call', id: null }),
        grid({ type: 'highlightCell', cells: [], style: 'found' }),
        grid({ type: 'highlightCell', cells: [[0, n]], style: 'found' }),
      );
    t.auxiliary('result', 'map', { n, fib: result, calls: total });
    return t.finish();
  },
});
