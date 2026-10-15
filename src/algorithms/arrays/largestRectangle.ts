import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import type { PlainArrayInput } from './input';
import { generateHeights, heightsSchema } from './monotonicInput';

const source = `function largestRectangle(h: number[]): number {
  const stack: number[] = [];                 // indices, heights increasing upwards
  let best = 0;
  for (let i = 0; i <= h.length; i++) {
    const height = i === h.length ? 0 : h[i];  // a sentinel to drain the stack
    while (stack.length > 0 && h[stack[stack.length - 1]] >= height) {
      const top = stack.pop();
      const left = stack.length === 0 ? -1 : stack[stack.length - 1];
      const width = i - left - 1;             // the bar spreads to both barriers
      best = Math.max(best, h[top] * width);
    }
    stack.push(i);
  }
  return best;
}
`;

export const largestRectangle = defineAlgorithm({
  id: 'largest-rectangle',
  name: 'Largest rectangle in a histogram',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['monotonic-stack', 'single-pass', 'histogram'],
  source: { ts: source },
  inputSchema: heightsSchema('Bar heights'),
  generateInput: (seed) => generateHeights(seed),
  run(input: PlainArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const heights = input.values;
    const stack: number[] = [];
    let best = 0;
    let bestSpan: [number, number] = [0, 0];
    let bestHeight = 0;
    let pops = 0;

    const show = (): void => {
      t.highlight(stack.slice(), 'compare');
      t.aux(stack.map((i) => heights[i] ?? 0));
    };

    t.line(2).say(
      'Every rectangle is limited by its shortest bar, so ask instead: for each bar, how wide a ' +
        'rectangle can it be the shortest of? It spreads left and right until it meets something ' +
        'shorter. Finding those two barriers by looking outwards from every bar costs O(n²); a ' +
        'stack of bars whose barriers are not yet known finds them all in one pass.',
    );
    show();

    for (let i = 0; i <= n; i++) {
      const height = i === n ? 0 : (heights[i] ?? 0);
      if (i < n) {
        t.line(5)
          .say(`Bar ${String(i)}, height ${String(height)}.`)
          .pointer('i', i);
      } else {
        t.line(5).say(
          'Past the last bar, treat the height as 0. Nothing can be shorter, so this drains ' +
            'whatever is still on the stack and settles the bars that never met a shorter one ' +
            'on their right.',
        );
        t.pointer('i', null);
      }
      show();

      while (stack.length > 0 && (heights[stack[stack.length - 1] ?? 0] ?? 0) >= height) {
        const top = stack.pop() ?? 0;
        pops++;
        const left = stack.length === 0 ? -1 : (stack[stack.length - 1] ?? -1);
        const width = i - left - 1;
        const area = (heights[top] ?? 0) * width;
        /**
         * The width reaches from just past the barrier on the left to just before the current
         * bar, so it counts the popped bar and everything between the two — not merely the run
         * that was on the stack, which is the easy way to get this one short.
         */
        const settled =
          `${String(heights[top] ?? 0)} at index ${String(top)} has met something shorter, so ` +
          `its rectangle is settled: it spreads from ${String(left + 1)} to ` +
          `${String(i - 1)}, which is ${plural(width, 'bar')} wide, for an area of ` +
          `${String(heights[top] ?? 0)} × ${String(width)} = ${String(area)}.`;
        /**
         * The pop test takes equal heights too, so a bar can come off against its own twin, and
         * then the span just measured is not the rectangle it will end up with: the loop stops on
         * the next bar (the stack below is strictly shorter), bar `i` is pushed onto the same
         * barrier, and is popped further right. The whole width of a run of equal bars is only
         * ever credited to its last bar, so the frame may promise a wider span and not the widest.
         * That wider span is also why the best-so-far note is interpolated here rather than
         * appended: after the clause about bar `i` it is the nearest span a bare "that" can name,
         * and it is the one area on the frame that is not the best so far.
         */
        const matched =
          `${String(heights[top] ?? 0)} at index ${String(top)} has met something exactly as ` +
          `tall. Equal counts as met, so it comes off now against a span from ` +
          `${String(left + 1)} to ${String(i - 1)}, ${plural(width, 'bar')} wide, for an area ` +
          `of ${String(heights[top] ?? 0)} × ${String(width)} = ${String(area)}.` +
          (area > best ? ' That area is the best so far.' : '') +
          ` That is not its widest rectangle — index ${String(i)} is the same height and sits ` +
          'on the same left barrier, so a wider span is credited to that bar when it is settled.';
        t.line(9)
          .say(
            (heights[top] ?? 0) === height
              ? matched
              : settled + (area > best ? ' That is the best so far.' : ''),
          )
          .highlight([top], area > best ? 'found' : 'muted');
        if (area > best) {
          best = area;
          bestSpan = [left + 1, i - 1];
          bestHeight = heights[top] ?? 0;
        }
        show();
      }

      if (i < n) {
        stack.push(i);
        t.line(12)
          .say(
            `Bar ${String(i)} joins the stack; its right-hand barrier is still unknown. The ` +
              'stack reads ' +
              `${stack.map((j) => String(heights[j] ?? 0)).join(' < ')} upwards — increasing, ` +
              'because anything taller behind it would already have been settled.',
          )
          .note('push');
        show();
      }
    }

    t.highlight([], 'compare');
    t.highlight([], 'muted');
    t.aux(null);
    t.line(14)
      .say(
        `The largest rectangle is ${String(best)}: ${plural(bestSpan[1] - bestSpan[0] + 1, 'bar')} ` +
          `wide at height ${String(bestHeight)}, spanning indices ${String(bestSpan[0])} to ` +
          `${String(bestSpan[1])}. Every bar was pushed once and popped once, ` +
          `${plural(pops, 'pop')} in all, so the whole thing is one pass.`,
      )
      .highlight(
        Array.from({ length: bestSpan[1] - bestSpan[0] + 1 }, (_, k) => bestSpan[0] + k),
        'found',
      );
    t.range('largest rectangle', bestSpan[0], bestSpan[1]);
    t.auxiliary('result', 'map', {
      area: best,
      height: bestHeight,
      width: bestSpan[1] - bestSpan[0] + 1,
      pops,
    });
    return t.finish();
  },
});
