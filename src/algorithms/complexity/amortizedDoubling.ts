import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import {
  amortizedSchema,
  CHARGE,
  generateAmortizedInput,
  growthOf,
  type AmortizedInput,
} from './amortizedInput';

const source = `push(v) {
  let cost = 1;                       // the write itself
  if (length === capacity) {
    capacity = grow(capacity);        // double it, or add one
    for (let i = 0; i < length; i++)  // copy the old store across
      cost = cost + 1;
  }
  store[length] = v;
  length = length + 1;
  total = total + cost;               // what the run has cost so far
  bank = bank + CHARGE - cost;        // charge 3, spend what the push took
  return cost;
}
`;

/** Two decimal places, so a running average that is drifting can be seen to drift. */
const round = (value: number): number => Math.round(value * 100) / 100;

export const amortizedDoubling = defineAlgorithm({
  id: 'amortized-doubling',
  name: 'Amortised cost of a growing array',
  category: 'complexity',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(1)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['amortised', 'accounting-method', 'aggregate-method', 'doubling', 'credits'],
  source: { ts: source },
  inputSchema: amortizedSchema,
  generateInput: (seed) => generateAmortizedInput(seed),
  run(input: AmortizedInput) {
    const pushes = Math.max(4, Math.min(24, Math.round(input.pushes)));
    const growth = growthOf(input);
    const start = Math.max(1, Math.min(4, Math.round(input.capacity)));
    // The bars are the costs, not the values. A run of this page is a picture of the cost of
    // each push in turn, which is the thing the analysis is about.
    const t = ArrayTracer.fromValues([]);

    let capacity = start;
    let length = 0;
    let total = 0;
    let bank = 0;
    let overdrawn = false;
    const spikes: number[] = [];
    const flat: number[] = [];

    const report = (cost: number) => {
      t.auxiliary('per push', 'map', {
        'this push': cost,
        total,
        average: round(total / Math.max(1, length)),
        'in the bank': bank,
        'went negative': overdrawn ? 'yes' : 'no',
      });
    };

    t.line(2)
      .say(
        `Every bar is one push, and its height is what that push cost: one write, plus one for ` +
          `every value copied when the store ran out of room. The store starts with room for ` +
          `${plural(start, 'value')}, and each push is charged ${String(CHARGE)} whatever it ` +
          `actually costs — the difference goes into the bank.`,
      )
      .note(`capacity ${String(capacity)}`);
    report(0);

    for (let i = 0; i < pushes; i++) {
      let cost = 1;
      if (length === capacity) {
        const older = capacity;
        capacity = growth === 'double' ? capacity * 2 : capacity + 1;
        cost += length;
        t.line(4)
          .say(
            `Push ${String(i + 1)} finds the store full at ${plural(older, 'value')}. ` +
              `${growth === 'double' ? 'Doubling' : 'Adding one'} takes it to ` +
              `${String(capacity)}, and everything already there has to be copied across: ` +
              `${plural(length, 'copy', 'copies')} on top of the write.`,
          )
          .note(`capacity ${String(capacity)}`);
        report(cost);
        spikes.push(i);
      }

      total += cost;
      bank += CHARGE - cost;
      if (bank < 0) overdrawn = true;
      length++;
      if (cost === 1) flat.push(i);

      t.line(cost === 1 ? 8 : 6)
        .say(
          cost === 1
            ? `Push ${String(i + 1)} lands in a free slot: cost 1, and ${String(CHARGE - 1)} ` +
                `credits go into the bank, which now holds ${String(bank)}.`
            : `Push ${String(i + 1)} cost ${String(cost)}. The bank pays for it and drops to ` +
                `${String(bank)}${bank < 0 ? ' — which it was not supposed to do.' : '.'}`,
        )
        .append(cost);
      // Both groups are re-emitted every step: a highlight replaces its whole group, so listing
      // only the newest index would rub out every bar coloured before it.
      t.highlight([...spikes], 'swap');
      t.highlight([...flat], 'sorted');
      t.pointer('now', i);
      report(cost);
    }

    t.pointer('now', null);
    const average = round(total / pushes);
    t.line(10)
      .say(
        growth === 'double'
          ? `${plural(pushes, 'push', 'pushes')} cost ${String(total)} in total, an average of ` +
              `${String(average)} each. The red bars are the copies, and they get rarer exactly ` +
              `as fast as they get taller, so the total stays below ${String(CHARGE)}n and the ` +
              `average never climbs. The bank never went negative: that is the proof, not the ` +
              `average — a charge of ${String(CHARGE)} covered every push in advance.`
          : `${plural(pushes, 'push', 'pushes')} cost ${String(total)} in total, an average of ` +
              `${String(average)} each, and the average is still climbing. Growing by one copies ` +
              `the whole store on every single push, so the total is the triangle ` +
              `1 + 2 + … + n and the cost per push grows with n. The bank went negative, which ` +
              `is where the argument for O(1) breaks: no fixed charge can pay for this.`,
      )
      .highlight([...spikes], 'swap');
    report(0);
    return t.finish();
  },
});
