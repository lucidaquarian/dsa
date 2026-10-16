import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateRotationInput, rotationSchema, type RotationInput } from './input';

const source = `function rotateLeft(a: number[], by: number): number[] {
  const n = a.length, k = ((by % n) + n) % n;
  for (let start = 0; start < gcd(n, k); start++) {
    let at = start;
    const held = a[start];                  // the one value this cycle would lose
    for (;;) {
      const from = (at + k) % n;            // whatever belongs at \`at\` sits k ahead
      if (from === start) break;            // the hops have come full circle
      a[at] = a[from];
      at = from;
    }
    a[at] = held;                           // close the cycle with the saved value
  }
  return a;
}
`;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export const rotateCyclic = defineAlgorithm({
  id: 'cyclic-rotation',
  name: 'Array rotation (cyclic replacement)',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['rotation', 'cycles', 'number-theory', 'linear', 'in-place'],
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
            : `Rotating by ${String(input.by)} is a whole number of full turns, so every value ` +
                'is already where it belongs.',
        )
        .note('nothing to do');
      t.auxiliary('cycles', 'map', { by: input.by, effective: k, cycles: 0 });
      return t.finish();
    }

    const cycles = gcd(n, k);
    /** Indices already in their final home, across every cycle so far. A highlight replaces
     * the ids for its style, so this has to carry over from one cycle to the next. */
    const placed: number[] = [];

    t.line(3)
      .say(
        `Every value hops straight to where it belongs. Following the hops from one index ` +
          `traces a cycle, and index 0's cycle need not reach everything: there are ` +
          `gcd(${String(n)}, ${String(k)}) = ${String(cycles)} separate ` +
          `${cycles === 1 ? 'cycle' : 'cycles'}, so that many starting points cover the array.`,
      )
      .auxiliary('cycles', 'map', { by: input.by, effective: k, cycles, placed: 0 });

    // No phase is named here, deliberately. A cycle looks like a phase, but there are
    // gcd(n, k) of them, which is arithmetic about the input rather than structure of the
    // algorithm: at the schema minimum n = 3 the count is always 1, so the axis could never
    // appear; at n = 12 it is 1 for half the legal `by` values; and at n = 24, by = 12 it is
    // 12 — over the eight the axis can show, and a new label every eleventh step of a
    // 137-step run, which is a step marker rather than a place. An axis that comes and goes
    // with the greatest common divisor is worse than the plain one.
    for (let start = 0; start < cycles; start++) {
      let at = start;
      const held = t.get(start);
      t.line(5)
        .say(
          `Cycle ${String(start + 1)} of ${String(cycles)}: put ${String(held)} aside. It is ` +
            'the one value in this cycle that has nowhere to be read back from once the hops ' +
            'begin.',
        )
        .pointer('start', start);
      t.pointer('at', at);

      for (;;) {
        const from = (at + k) % n;
        if (from === start) {
          t.line(8)
            .say(`The next hop would land back on ${String(start)}, so the cycle is closed.`)
            // Emitted, not merely armed: the loop breaks here, so nothing else in this cycle
            // would carry the sentence that says why it stopped.
            .note('cycle closed');
          break;
        }
        t.line(9)
          .say(
            `Index ${String(at)} should hold whatever sits ${String(k)} ahead, at ` +
              `${String(from)}: that is ${String(t.get(from))}.`,
          )
          .highlight([at, from], 'compare');
        t.set(at, t.get(from));
        placed.push(at);
        at = from;
        t.pointer('at', at);
        t.highlight(placed, 'sorted');
      }

      t.line(12).say(
        `Close the cycle: the value put aside, ${String(held)}, belongs at ${String(at)}.`,
      );
      t.set(at, held);
      placed.push(at);
      t.highlight(placed, 'sorted');
      t.highlight([], 'compare');
    }

    t.line(14)
      .say(
        `Rotated left by ${String(k)} in ${String(cycles)} ` +
          `${cycles === 1 ? 'cycle' : 'cycles'}. Every value was written exactly once, which is ` +
          'fewer writes than the three reversals need — paid for with the arithmetic that ' +
          'works out where the cycles start.',
      )
      .pointer('start', null);
    t.pointer('at', null);
    t.markSorted(Array.from({ length: n }, (_, i) => i));
    t.line(14).auxiliary('cycles', 'map', {
      by: input.by,
      effective: k,
      cycles,
      placed: placed.length,
    });
    return t.finish();
  },
});
