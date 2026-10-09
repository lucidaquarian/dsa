import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import type { PlainArrayInput } from './input';
import { generateHeights, heightsSchema } from './monotonicInput';

const source = `function nextGreater(a: number[]): number[] {
  const answer = new Array(a.length).fill(-1);
  const stack: number[] = [];                 // indices, values never increasing upwards
  for (let i = 0; i < a.length; i++) {
    while (stack.length > 0 && a[stack[stack.length - 1]] < a[i]) {
      answer[stack.pop()] = a[i];             // a[i] is the first larger value to its right
    }
    stack.push(i);                            // still waiting for something bigger
  }
  return answer;                              // whatever is left never found one
}
`;

export const nextGreaterElement = defineAlgorithm({
  id: 'next-greater-element',
  name: 'Next greater element',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['monotonic-stack', 'single-pass', 'amortised'],
  source: { ts: source },
  inputSchema: heightsSchema('Values'),
  generateInput: (seed) => generateHeights(seed),
  run(input: PlainArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const answer: number[] = Array.from({ length: n }, () => -1);
    const stack: number[] = [];
    let pops = 0;
    /** An unsettled answer is shown as a dash: nothing has been found, which is not a value. */
    const display = (v: number): number | string => (v === -1 ? '—' : v);

    const show = (): void => {
      t.highlight(stack.slice(), 'compare');
      t.aux(stack.map((i) => t.get(i)));
      t.auxiliary('answers', 'array', answer.map(display));
    };

    t.line(3).say(
      'For each value, the first larger one to its right. Comparing every pair costs O(n²), and ' +
        'most of that work is wasted: once a value has been beaten it can never be the answer ' +
        'for anything further along. So keep only the values still waiting for something bigger ' +
        '— read from the bottom up they never increase, since anything a new value beats is ' +
        'settled on the spot, and that is the whole invariant.',
    );
    show();

    for (let i = 0; i < n; i++) {
      const value = t.get(i);
      t.line(4)
        .say(`At index ${String(i)}, holding ${String(value)}.`)
        .pointer('i', i);
      show();

      while (stack.length > 0) {
        const top = stack[stack.length - 1] ?? 0;
        if (t.get(top) >= value) {
          t.line(5).say(
            `${String(t.get(top))} on top of the stack is not smaller than ${String(value)}, so ` +
              'it is still waiting, and everything under it is at least as large. Nothing more ' +
              'to do.',
          );
          show();
          break;
        }
        stack.pop();
        pops++;
        answer[top] = value;
        t.line(6)
          .say(
            `${String(t.get(top))} at index ${String(top)} has been waiting, and ${String(value)} ` +
              'is the first thing to beat it. That is its answer, settled for good.',
          )
          .highlight([top], 'found');
        show();
      }

      stack.push(i);
      const waiting = stack.map((j) => t.get(j));
      /** The pops run on a strict `<`, so the stack never increases but may hold equal values. */
      const tied = waiting.some((v, k) => k > 0 && v === waiting[k - 1]);
      t.line(8)
        .say(
          `${String(value)} now waits in turn. The stack reads ${waiting.join(' ≥ ')} from the ` +
            'bottom up, which never increases: anything strictly smaller was settled on the spot ' +
            'by the value that beat it.' +
            (tied ? ' Equal values both stay, since an equal value is not a greater one.' : ''),
        )
        .note('push');
      show();
    }

    t.pointer('i', null);
    t.highlight([], 'compare');
    const unresolved = stack.slice();
    /**
     * Every settled value is marked, not merely whichever one was settled last. The `found` style
     * is left over from the final pop otherwise, so one arbitrary bar stands lit while others just
     * as settled sit plain — a distinction the frame is not making.
     */
    t.highlight(
      answer.flatMap((v, i) => (v === -1 ? [] : [i])),
      'found',
    );
    t.line(10)
      .say(
        unresolved.length === 0
          ? `Every value found a larger one to its right, over ${plural(pops, 'pop')}.`
          : `${plural(unresolved.length, 'value')} never found anything larger and keep −1: ` +
              `${unresolved.map((j) => String(t.get(j))).join(', ')}. Each index was pushed once ` +
              `and popped at most once, ${plural(pops, 'pop')} in all, which is why one pass ` +
              'settles every answer.',
      )
      .highlight(unresolved, 'error');
    t.aux(null);
    t.auxiliary('answers', 'array', answer.map(display));
    t.auxiliary('work', 'map', {
      pushes: n,
      pops,
      'never beaten': unresolved.length,
    });
    return t.finish();
  },
});
