import { createRng } from '@/engine/random';
import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { TreeTracer } from '@/engine/tracer';

const source = `function fib(n: number): number {
  if (n <= 1) return n;                        // a base case returns without calling on
  return fib(n - 1) + fib(n - 2);              // two calls: the tree branches
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  return n * factorial(n - 1);                 // one call: the tree is a chain
}

function power(base: number, n: number): number {
  if (n === 0) return 1;
  const half = power(base, Math.floor(n / 2)); // one call on half the problem
  return n % 2 === 0 ? half * half : half * half * base;
}
`;

export type Which = 'fibonacci' | 'factorial' | 'power';

export interface RecursionInput {
  fn: string;
  n: number;
}

const BASE = 2;

export const recursionTree = defineAlgorithm({
  id: 'recursion-tree',
  name: 'Recursion tree and call stack',
  category: 'backtracking',
  structure: 'tree',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(2^n)' },
    space: 'O(n)',
  },
  tags: ['recursion', 'call-stack', 'tree'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'select',
        key: 'fn',
        label: 'Function',
        options: ['fibonacci', 'factorial', 'power'],
        default: 'fibonacci',
      },
      { kind: 'int', key: 'n', label: 'n', range: [0, 8], default: 6 },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    const fns: Which[] = ['fibonacci', 'factorial', 'power'];
    const fn = fns[rng.int(0, 2)] ?? 'fibonacci';
    // Small enough to watch, large enough to have a shape: a chain of one node, or a
    // Fibonacci tree with nothing repeated in it, says nothing about recursion.
    return { fn, n: fn === 'fibonacci' ? rng.int(5, 6) : rng.int(5, 8) };
  },
  run(input: RecursionInput) {
    const fn: Which = input.fn === 'factorial' || input.fn === 'power' ? input.fn : 'fibonacci';
    // `clampInt`, not `Math.max`/`Math.min`: an input that omits the field is legal (see
    // engine/validate.ts), and NaN passes through both bounds untouched. `arg <= 1` is then
    // false for ever, so fibonacci recursed on NaN until the engine's event ceiling stopped it —
    // around five thousand frames deep, each frame cloning a tree of five thousand nodes, so
    // the page took minutes to produce the error instead of an animation.
    const n = clampInt(input.n, 0, 8, 6);
    const t = TreeTracer.empty();

    const label = (arg: number): string =>
      fn === 'fibonacci'
        ? `fib(${String(arg)})`
        : fn === 'factorial'
          ? `${String(arg)}!`
          : `${String(BASE)}^${String(arg)}`;

    const stack: string[] = [];
    const counts = new Map<number, number>();
    let calls = 0;
    let deepest = 0;
    let returns = 0;

    const show = (): void => {
      t.auxiliary('call stack', 'stack', [...stack].reverse());
    };

    t.line(fn === 'fibonacci' ? 1 : fn === 'factorial' ? 6 : 11).say(
      'Two pictures of one run. The tree holds every call ever made and keeps them all; the ' +
        'stack holds only the calls still waiting for an answer, which is always a single path ' +
        'from the root down to wherever the work is now.',
    );
    show();

    const call = (arg: number, parent: string | null, side: 'left' | 'right'): number => {
      calls++;
      counts.set(arg, (counts.get(arg) ?? 0) + 1);
      const id = t.createNode(label(arg));
      if (parent === null) t.setRoot(id);
      else t.setChild(parent, side, id);
      stack.push(label(arg));
      deepest = Math.max(deepest, stack.length);
      t.line(fn === 'fibonacci' ? 1 : fn === 'factorial' ? 6 : 11)
        .say(`Call ${label(arg)}. It goes on the stack and stays there until it has an answer.`)
        .highlightNode([id], 'active');
      show();

      let value: number;
      if (fn === 'fibonacci' && arg <= 1) {
        value = arg;
        t.line(2)
          .say(`${label(arg)} is a base case: it answers ${String(value)} without calling on.`)
          .highlightNode([id], 'found');
      } else if (fn === 'factorial' && arg <= 1) {
        value = 1;
        t.line(7)
          .say(`${label(arg)} is a base case: it answers 1 without calling on.`)
          .highlightNode([id], 'found');
      } else if (fn === 'power' && arg === 0) {
        value = 1;
        t.line(12)
          .say(`${label(arg)} is a base case: anything to the power zero is 1.`)
          .highlightNode([id], 'found');
      } else if (fn === 'fibonacci') {
        const left = call(arg - 1, id, 'left');
        const right = call(arg - 2, id, 'right');
        value = left + right;
        t.line(3)
          .say(
            `Both halves of ${label(arg)} are back: ${String(left)} + ${String(right)} = ` +
              `${String(value)}.`,
          )
          .highlightNode([id], 'compare');
      } else if (fn === 'factorial') {
        const below = call(arg - 1, id, 'left');
        value = arg * below;
        t.line(8)
          .say(
            `${label(arg - 1)} came back as ${String(below)}, so ${label(arg)} is ${String(value)}.`,
          )
          .highlightNode([id], 'compare');
      } else {
        const half = call(Math.floor(arg / 2), id, 'left');
        value = arg % 2 === 0 ? half * half : half * half * BASE;
        t.line(14)
          .say(
            `${label(Math.floor(arg / 2))} came back as ${String(half)}. Squaring it ` +
              (arg % 2 === 0 ? '' : `and multiplying by ${String(BASE)} `) +
              `gives ${String(value)}.`,
          )
          .highlightNode([id], 'compare');
      }

      returns++;
      t.setNodeMeta(id, '', value);
      t.visit(id);
      stack.pop();
      show();
      return value;
    };

    const answer = call(n, null, 'left');
    t.highlightNode([], 'active');
    t.highlightNode([], 'compare');
    t.highlightNode([], 'found');

    /**
     * The largest repeated argument, not the commonest one. Base cases repeat most often and
     * cost nothing to redo; the point is that a whole subtree above one gets rebuilt.
     */
    const repeated = [...counts.entries()]
      .filter(([, times]) => times > 1)
      .sort((a, b) => b[0] - a[0]);
    const worst = repeated[0];

    t.auxiliary('calls', 'map', {
      answer,
      calls,
      returns,
      'deepest stack': deepest,
      'distinct arguments': counts.size,
    });
    t.line(fn === 'fibonacci' ? 3 : fn === 'factorial' ? 8 : 14)
      .say(
        `${label(n)} = ${String(answer)}, from ${plural(calls, 'call')} and the same number of ` +
          `returns. The stack never held more than ${plural(deepest, 'call')} at once, which is ` +
          'what the recursion actually costs in memory — the tree is the history, not the state.' +
          (worst
            ? ` And the tree repeats itself: ${label(worst[0])} ` +
              `was worked out ${plural(worst[1], 'separate time')} from scratch, and everything ` +
              'below it along with it. Remembering answers instead of recomputing them is ' +
              'exactly what memoisation does.'
            : ' Nothing is computed twice here, so memoisation would save nothing.'),
      )
      .note('done');
    return t.finish();
  },
});
