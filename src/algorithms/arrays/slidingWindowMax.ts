import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateWindowInput, windowSchema, type WindowInput } from './monotonicInput';

const source = `function windowMaxima(a: number[], k: number): number[] {
  const out: number[] = [];
  const deque: number[] = [];                 // indices, values decreasing front to back
  for (let i = 0; i < a.length; i++) {
    if (deque[0] === i - k) deque.shift();     // the front has slid out of the window
    while (deque.length > 0 && a[deque[deque.length - 1]] <= a[i])
      deque.pop();                            // smaller and older: never the answer again
    deque.push(i);
    if (i >= k - 1) out.push(a[deque[0]]);     // the front is the window's maximum
  }
  return out;
}
`;

export const slidingWindowMax = defineAlgorithm({
  id: 'sliding-window-max',
  name: 'Sliding window maximum',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(k)' },
  tags: ['monotonic-deque', 'sliding-window', 'single-pass'],
  source: { ts: source },
  inputSchema: windowSchema,
  generateInput: (seed) => generateWindowInput(seed),
  run(input: WindowInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const k = Math.min(Math.max(input.k, 1), Math.max(1, n));
    const values = input.values;
    const deque: number[] = [];
    const maxima: number[] = [];
    let evictions = 0;
    let expiries = 0;

    const show = (): void => {
      t.highlight(deque.slice(), 'compare');
      t.aux(deque.map((i) => values[i] ?? 0));
      t.auxiliary('maxima', 'array', maxima.slice());
    };

    t.line(3).say(
      `The largest value in every window of ${String(k)}. Rescanning each window costs O(nk), ` +
        'and repeats almost all of its work. The saving comes from noticing that a value with a ' +
        'larger one after it is finished: it can never be the answer for any later window, ' +
        'because that larger value is in every window it is. So throw it away at once.',
    );
    show();

    for (let i = 0; i < n; i++) {
      const value = values[i] ?? 0;
      t.line(4)
        .say(`At index ${String(i)}, holding ${String(value)}.`)
        .pointer('i', i);
      if (i >= k - 1) t.range('window', i - k + 1, i);
      show();

      if (deque.length > 0 && deque[0] === i - k) {
        const gone = deque.shift() ?? 0;
        expiries++;
        t.line(5)
          .say(
            `The front of the deque is index ${String(gone)}, which has just slid out of the ` +
              'window. It leaves because of where it is, not because of its size — this is the ' +
              'only reason a maximum is ever discarded.',
          )
          .highlight([gone], 'muted');
        show();
      }

      while (deque.length > 0 && (values[deque[deque.length - 1] ?? 0] ?? 0) <= value) {
        const dropped = deque.pop() ?? 0;
        evictions++;
        t.line(6)
          .say(
            `${String(values[dropped] ?? 0)} at index ${String(dropped)} is no larger than ` +
              `${String(value)}, which is newer, so it stays in the window at least as long. It ` +
              'can never be a maximum again and is dropped.',
          )
          .highlight([dropped], 'muted');
        show();
      }

      deque.push(i);
      t.line(8)
        .say(
          `${String(value)} joins the back. The deque reads ` +
            `${deque.map((j) => String(values[j] ?? 0)).join(' > ')} from the front, which is ` +
            'decreasing — so its front is always the largest thing still in the window.',
        )
        .note('push');
      show();

      if (i >= k - 1) {
        const front = deque[0] ?? 0;
        maxima.push(values[front] ?? 0);
        t.line(9)
          .say(
            `The window is ${String(i - k + 1)} to ${String(i)}, and its maximum is ` +
              `${String(values[front] ?? 0)} — read straight off the front, with no scan.`,
          )
          .highlight([front], 'found');
        show();
      }
    }

    t.pointer('i', null);
    t.highlight([], 'compare');
    t.highlight([], 'muted');
    t.aux(null);
    /**
     * The range stays on the final window rather than being cleared: `range` cannot be removed
     * once set, and the last window is the one the closing frame is talking about anyway.
     */
    t.line(11)
      .say(
        `${plural(maxima.length, 'window')}, ${plural(maxima.length, 'answer')}: ` +
          `${maxima.join(', ')}. Each index entered the deque once and left at most once — ` +
          `${plural(evictions, 'value')} dropped for being too small, ` +
          `${plural(expiries, 'value')} for sliding out of range, and ` +
          `${plural(deque.length, 'index', 'indices')} still waiting at the end — so the whole ` +
          'sweep is O(n) however wide the window is.',
      )
      .highlight(deque.slice(), 'found');
    t.auxiliary('maxima', 'array', maxima.slice());
    t.auxiliary('work', 'map', {
      windows: maxima.length,
      'dropped as smaller': evictions,
      'slid out': expiries,
      'deque at end': deque.length,
    });
    return t.finish();
  },
});
