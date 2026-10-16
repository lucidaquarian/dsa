import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateRotationInput, rotationSchema, type RotationInput } from './input';

const source = `function rotateLeft(a: number[], by: number): number[] {
  const n = a.length, k = ((by % n) + n) % n;
  reverse(a, 0, k - 1);                     // the part that belongs at the end
  reverse(a, k, n - 1);                     // the part that belongs at the front
  reverse(a, 0, n - 1);                     // flip the whole thing back the right way
  return a;
}

function reverse(a: number[], i: number, j: number) {
  while (i < j) [a[i++], a[j--]] = [a[j], a[i]];
}
`;

export const rotateReversal = defineAlgorithm({
  id: 'array-rotation',
  name: 'Array rotation (reversal method)',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['rotation', 'reversal', 'two-pointers', 'linear', 'in-place'],
  source: { ts: source },
  inputSchema: rotationSchema(),
  generateInput: (seed) => generateRotationInput(seed),
  run(input: RotationInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const k = n === 0 ? 0 : ((input.by % n) + n) % n;

    if (n === 0 || k === 0) {
      t.line(2)
        .say(
          n === 0
            ? 'An empty array has nothing to rotate.'
            : `Rotating by ${String(input.by)} is a whole number of full turns, so the array ` +
                'comes back to where it started.',
        )
        .note('nothing to do');
      t.auxiliary('rotation', 'map', { by: input.by, effective: k });
      return t.finish();
    }

    let swaps = 0;

    /**
     * One reversal, narrated as its own stretch so the three stages stay legible. They are also
     * the run's three phases, which is what `label` is for: it names them on the scrubber.
     */
    const reverse = (from: number, to: number, line: number, label: string, why: string): void => {
      t.line(line).say(why).phase(label);
      t.range('reversing', from, to);
      let i = from;
      let j = to;
      while (i < j) {
        t.line(10)
          .say(`Swap ${String(t.get(i))} and ${String(t.get(j))}.`)
          .highlight([i, j], 'compare');
        t.swap(i, j);
        swaps++;
        i++;
        j--;
      }
      t.highlight([], 'compare');
    };

    t.line(2)
      .say(
        `Rotating left by ${String(k)} means the first ${String(k)} values belong at the end. ` +
          'Reversing each part and then the whole array gets them there without a second array ' +
          'and without working out where each value lands.',
      )
      .auxiliary('rotation', 'map', { by: input.by, effective: k, size: n });

    reverse(
      0,
      k - 1,
      3,
      `first ${String(k)}`,
      `Reverse the first ${String(k)} values — the ones that belong at the end.`,
    );
    reverse(
      k,
      n - 1,
      4,
      `last ${String(n - k)}`,
      `Reverse the remaining ${String(n - k)} — the ones that belong first.`,
    );
    reverse(
      0,
      n - 1,
      5,
      `all ${String(n)}`,
      'Now reverse the whole array. Each half was already back to front, so this flips both ' +
        'the right way round and swaps their order at the same time.',
    );

    t.line(6)
      .say(
        `Rotated left by ${String(k)}. Three reversals touch every value at most twice, so this ` +
          'is one linear pass in disguise, with nothing held aside.',
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    // the real count, so it can be held against the cyclic page's one write per value
    t.line(6).auxiliary('rotation', 'map', {
      by: input.by,
      effective: k,
      swaps,
      writes: swaps * 2,
    });
    return t.finish();
  },
});
