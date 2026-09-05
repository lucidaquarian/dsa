import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateJumps, jumpSchema, type JumpInput } from './input';

const source = `function canJump(jumps: number[]): boolean {
  let reach = 0;
  for (let i = 0; i < jumps.length; i++) {
    if (i > reach) return false;                  // this square was never reachable
    reach = Math.max(reach, i + jumps[i]);        // the furthest anything so far can get
  }
  return true;
}
`;

export const jumpGame = defineAlgorithm({
  id: 'jump-game',
  name: 'Jump game',
  category: 'greedy',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['greedy', 'one-pass', 'reachability'],
  source: { ts: source },
  inputSchema: jumpSchema,
  generateInput: (seed) => generateJumps(seed),
  run(input: JumpInput) {
    const jumps = input.jumps;
    const t = ArrayTracer.fromValues(jumps);
    const last = jumps.length - 1;
    let reach = 0;
    let bestAt = 0;

    const show = (i: number): void => {
      t.auxiliary('reach', 'map', {
        at: i,
        'furthest reachable': reach,
        'set from': bestAt,
        'squares left': Math.max(0, last - reach),
      });
    };

    t.line(2)
      .say(
        `Each square says how far a jump from it may go — up to that many squares forward, not ` +
          `exactly that many. The question is only whether square ${String(last)} can be ` +
          'reached at all, and that turns out not to need any route: one number is enough.',
      )
      .pointer('reach', 0);
    show(0);

    for (let i = 0; i < jumps.length; i++) {
      const jump = jumps[i] ?? 0;
      t.line(4)
        .say(`Square ${String(i)}: is it within reach (${String(reach)})?`)
        .pointer('at', i);
      show(i);
      if (i > reach) {
        t.line(4)
          .say(
            `${String(i)} is past the furthest anything can reach, so nothing gets here — and ` +
              `nothing beyond it either. Square ${String(last)} is unreachable.`,
          )
          .highlight([i], 'error');
        t.pointer('at', null);
        t.highlight(
          Array.from({ length: reach + 1 }, (_, k) => k),
          'muted',
        );
        t.auxiliary('result', 'map', {
          'can finish': false,
          'stuck at': i,
          'furthest reachable': reach,
        });
        return t.finish();
      }
      if (i + jump > reach) {
        reach = i + jump;
        bestAt = i;
        t.line(5)
          .say(
            `From ${String(i)} a jump of ${String(jump)} lands as far as ${String(reach)} — ` +
              'further than anything before it. That is the only thing worth remembering: how ' +
              'the square was reached never matters again.',
          )
          .pointer('reach', Math.min(reach, last));
        t.highlight([i], 'active');
        show(i);
      } else {
        t.line(5)
          .say(
            `From ${String(i)} the best is ${String(i + jump)}, which is no further than ` +
              `${String(reach)}. The reach stands.`,
          )
          .highlight([i], 'compare');
        show(i);
      }
      if (reach >= last) {
        t.line(7)
          .say(
            `The reach has passed square ${String(last)}, so the end is certain from here — the ` +
              'rest of the squares cannot take it away.',
          )
          .note('settled');
        break;
      }
    }

    t.pointer('at', null);
    t.highlight([], 'compare');
    t.highlight([], 'active');
    t.line(7)
      .say(
        `Reachable: the furthest jump found gets to ${String(Math.min(reach, last))}, and every ` +
          `square up to ${String(last)} was inside the reach when it was passed. ` +
          `${plural(bestAt + 1, 'square')} had to be looked at, each once.`,
      )
      .highlight([last], 'found');
    t.pointer('reach', last);
    t.auxiliary('result', 'map', {
      'can finish': true,
      'furthest reachable': reach,
      'settled by': bestAt,
    });
    return t.finish();
  },
});
