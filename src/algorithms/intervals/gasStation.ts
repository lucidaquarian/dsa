import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { gasSchema, generateGas, type GasInput } from './input';

const source = `function canComplete(gas: number[], cost: number[]): number {
  let total = 0, tank = 0, start = 0;
  for (let i = 0; i < gas.length; i++) {
    const gain = gas[i] - cost[i];
    total += gain;
    tank += gain;
    if (tank < 0) {                               // cannot reach i + 1 from start
      start = i + 1;                              // so no station in start..i can either
      tank = 0;
    }
  }
  return total >= 0 ? start : -1;                 // enough fuel overall means start works
}
`;

export const gasStation = defineAlgorithm({
  id: 'gas-station',
  name: 'Gas station circuit',
  category: 'greedy',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['greedy', 'one-pass', 'prefix-sums'],
  source: { ts: source },
  inputSchema: gasSchema,
  generateInput: (seed) => generateGas(seed),
  run(input: GasInput) {
    const gas = input.gas;
    const cost = input.cost.length === gas.length ? input.cost : gas.map(() => 0);
    const gains = gas.map((fuel, i) => fuel - (cost[i] ?? 0));
    const t = ArrayTracer.fromValues(gains);

    let total = 0;
    let tank = 0;
    let start = 0;
    let resets = 0;

    const show = (i: number): void => {
      t.auxiliary('drive', 'map', {
        'starting from': start,
        'tank since then': tank,
        'total so far': total,
        at: i,
      });
    };

    t.line(2)
      .say(
        'Each square is one station: the fuel it gives minus the fuel needed to reach the next. ' +
          'Only the difference matters, so the circuit is a ring of gains and losses, and the ' +
          'question is where to start so the running total never goes below zero.',
      )
      .pointer('start', 0);
    show(0);

    for (let i = 0; i < gains.length; i++) {
      const gain = gains[i] ?? 0;
      total += gain;
      tank += gain;
      t.line(5).say(
        `Station ${String(i)} gives ${String(gas[i] ?? 0)} and costs ${String(cost[i] ?? 0)}: ` +
          `${gain >= 0 ? '+' : ''}${String(gain)}. Tank since ${String(start)}: ${String(tank)}.`,
      );
      // One pass is one candidate start: everything between two resets is a single attempt, and
      // this station is the first of the attempt now running. The label names the start being
      // tested, which is what a position in this trace means — the station index alone says
      // nothing about which run it belongs to.
      if (i === start) t.phase(`from ${String(start)}`);
      t.pointer('at', i);
      show(i);
      if (tank < 0) {
        resets++;
        t.line(8)
          .say(
            `The tank is short by ${String(-tank)}, so ${String(start)} cannot reach ` +
              `${String(i + 1)} — and neither can any station between them, because each of ` +
              'those starts with even less in the tank than this run had. Skip the lot.',
          )
          .highlight(
            Array.from({ length: i - start + 1 }, (_, k) => start + k),
            'error',
          );
        start = i + 1;
        tank = 0;
        t.line(9)
          .say(`Start again from ${String(start)} with an empty tank.`)
          .pointer('start', start >= gains.length ? null : start);
        show(i);
      }
    }

    t.pointer('at', null);
    if (total < 0) {
      t.line(12)
        .say(
          `The gains add to ${String(total)} across the whole ring, which is less than the ` +
            'losses. No starting point can work, whatever order the stations are visited in — ' +
            'the fuel simply is not there.',
        )
        .highlight([], 'error');
      // Every station is ruled out, and the picture should say so rather than emptying.
      t.highlight(
        gains.map((_, i) => i),
        'muted',
      );
      t.pointer('start', null);
      t.auxiliary('result', 'map', { 'can finish': false, 'total gain': total, resets });
      return t.finish();
    }

    t.line(12)
      .say(
        `The gains add to ${String(total)}, so the fuel exists — and the last start that ` +
          `survived is ${String(start)}. That is enough to be sure: everything after ` +
          `${String(start)} kept the tank non-negative, and everything before it is covered by ` +
          `the leftover ${String(total)}. ${plural(resets, 'restart')} along the way, all in one pass.`,
      )
      .highlight([start], 'found');
    t.pointer('start', start);
    t.auxiliary('result', 'map', {
      'can finish': true,
      'start at': start,
      'total gain': total,
      resets,
    });
    return t.finish();
  },
});
