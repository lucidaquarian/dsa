import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { digitSchema, digitShape, generateDigit, type DigitInput } from './digitInput';

const source = `function countUpTo(n: string, cap: number): number {
  let free = new Map<number, number>();          // prefixes already strictly below n
  let tight: number | null = 0;                  // the one prefix still equal to n's
  for (let k = 0; k < n.length; k++) {
    const limit = Number(n[k]);
    const next = new Map<number, number>();
    if (tight !== null) {
      for (let d = 0; d < limit; d++) add(next, tight + d, 1, cap);
      tight = tight + limit <= cap ? tight + limit : null;
    }
    for (const [sum, count] of free)
      for (let d = 0; d <= 9; d++) add(next, sum + d, count, cap);
    free = next;
  }
  let total = tight === null ? 0 : 1;
  for (const count of free.values()) total += count;
  return total;
}

function add(m: Map<number, number>, sum: number, by: number, cap: number): void {
  if (sum <= cap) m.set(sum, (m.get(sum) ?? 0) + by);   // a digit sum only ever grows
}
`;

export const digitDp = defineAlgorithm({
  id: 'digit-dp',
  name: 'Digit DP',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(d · S · 10)', average: 'O(d · S · 10)', worst: 'O(d · S · 10)' },
    space: 'O(S)',
  },
  tags: ['digit-dp', 'counting', 'tight-prefix', '2d-table'],
  source: { ts: source },
  inputSchema: digitSchema,
  generateInput: (seed) => generateDigit(seed),
  run(input: DigitInput) {
    const { bound, maxSum, digits } = digitShape(input);
    const len = digits.length;
    const cols = maxSum + 1;
    const rows = len + 1;
    const t = GridTracer.empty(rows, cols, {
      rowLabels: Array.from({ length: rows }, (_, k) => `p${String(k)}`),
      colLabels: Array.from({ length: cols }, (_, s) => String(s)),
      fill: null,
    });

    /** Cells that hold a number, so the green group can be re-emitted whole. */
    const filled = new Set<string>();
    const cells = (keys: Iterable<string>): CellRef[] =>
      [...keys].map((k) => {
        const [r, c] = k.split(':');
        return [Number(r), Number(c)] as CellRef;
      });

    let free = Array.from({ length: cols }, () => 0);
    let tight: number | null = 0;
    /** Where the tight prefix sat in each row: N's own digits, drawn as a spine at the end. */
    const spine: CellRef[] = [[0, 0]];
    /** Cell updates the table performs, against one pass per number for the brute force. */
    let work = 0;
    /** Extensions thrown away because the digit sum had already passed the cap. */
    let dropped = 0;

    const showCost = () => {
      t.auxiliary('cost', 'map', { 'table steps': work, numbers: bound + 1 });
    };

    t.line(2)
      .say(
        `How many of the ${plural(bound + 1, 'number')} from 0 to ${String(bound)} have digits ` +
          `adding up to ${String(maxSum)} or less? Rather than look at each one, walk the ` +
          `${plural(len, 'digit')} of ${String(bound)} left to right. Row p${String(len)} will ` +
          `hold every number in that range that stays inside the cap, written as a ` +
          `${String(len)}-digit prefix — leading zeros and all, so a short number is just a ` +
          `prefix that starts with zeros — grouped by its digit sum.`,
      )
      .setCell(0, 0, 1);
    filled.add('0:0');
    t.line(3)
      .say(
        `Before any digit is placed there is one prefix, the empty one, and it matches ` +
          `${String(bound)} exactly. That is the tight state, drawn in amber: every prefix ` +
          `in it is still pinned to ${String(bound)}'s own digits and cannot exceed them.`,
      )
      .highlightCell([[0, 0]], 'active');
    t.pointer('tight', [0, 0]);
    showCost();

    for (let k = 0; k < len; k++) {
      const limit = digits[k] ?? 0;
      const next = Array.from({ length: cols }, () => 0);
      let tightNext: number | null = null;
      const value = (s: number) => (next[s] ?? 0) + (tightNext === s ? 1 : 0);

      t.line(4)
        .say(
          `Digit ${String(k + 1)} of ${String(len)}. ${String(bound)} has ${String(limit)} here, ` +
            `so a prefix that is still tight may use 0 up to ${String(limit)}, and a prefix that ` +
            `is already below may use any of the ten digits.`,
        )
        .highlightCell([], 'path');

      const released: CellRef[] = [];
      if (tight !== null) {
        const at: number = tight;
        t.line(7)
          .say(
            `The tight prefix is ${String(bound)}'s first ${plural(k, 'digit')}, digit sum ` +
              `${String(at)}. There is only ever one of it, which is why a single amber cell ` +
              `stands in for the whole constraint.`,
          )
          .pointer('tight', [k, at]);

        for (let d = 0; d < limit; d++) {
          const sum = at + d;
          if (sum > maxSum) {
            dropped += 1;
            t.line(21)
              .say(
                `Choosing ${String(d)} would put the digit sum at ${String(sum)}, past the cap. ` +
                  `A digit sum only grows, so that prefix can never come back and is dropped.`,
              )
              .note('over the cap');
            continue;
          }
          next[sum] = (next[sum] ?? 0) + 1;
          work += 1;
          released.push([k + 1, sum]);
          t.line(8)
            .say(
              `Choose ${String(d)}, which is below ${String(limit)}. The prefix is now strictly ` +
                `smaller than ${String(bound)} whatever follows, so the constraint is gone: this ` +
                `is the release, and every one of the remaining ` +
                `${plural(len - k - 1, 'position')} may hold any digit at all.`,
            )
            .dependency([k + 1, sum], [[k, at]]);
          t.setCell(k + 1, sum, value(sum));
          filled.add(`${String(k + 1)}:${String(sum)}`);
          t.highlightCell([...released], 'path');
          showCost();
        }

        const stay: number = at + limit;
        if (stay <= maxSum) {
          tightNext = stay;
          work += 1;
          spine.push([k + 1, stay]);
          t.line(9)
            .say(
              `Choose ${String(limit)} instead and the prefix still matches ${String(bound)}. ` +
                `The tight state moves down a row to digit sum ${String(stay)}; it is still one ` +
                `prefix, still amber, still the only thing the bound constrains.`,
            )
            .setCell(k + 1, stay, value(stay));
          filled.add(`${String(k + 1)}:${String(stay)}`);
          t.highlightCell([[k + 1, stay]], 'active');
          t.pointer('tight', [k + 1, stay]);
          showCost();
        } else {
          dropped += 1;
          t.line(9)
            .say(
              `Matching ${String(bound)} here needs digit ${String(limit)}, which puts the sum ` +
                `at ${String(stay)} — past the cap. ${String(bound)} itself does not qualify, ` +
                `the tight state dies, and from here every prefix left is a free one.`,
            )
            .highlightCell([], 'active');
          t.pointer('tight', null);
        }
      }

      let rowDropped = 0;
      for (let target = 0; target < cols; target++) {
        let add = 0;
        const sources: CellRef[] = [];
        for (let d = 0; d <= 9; d++) {
          const from = target - d;
          if (from < 0) continue;
          const count = free[from] ?? 0;
          if (count === 0) continue;
          add += count;
          sources.push([k, from]);
        }
        if (add === 0) continue;
        next[target] = (next[target] ?? 0) + add;
        work += 1;
        t.line(12)
          .say(
            `${plural(add, 'free prefix', 'free prefixes')} reach digit sum ${String(target)} ` +
              `here: a prefix on sum ${String(Math.max(0, target - 9))} to ${String(target)} in ` +
              `the row above, extended by the digit that makes up the difference. Free prefixes ` +
              `never look at ${String(bound)} again.`,
          )
          .dependency([k + 1, target], sources);
        t.setCell(k + 1, target, value(target));
        filled.add(`${String(k + 1)}:${String(target)}`);
        showCost();
      }
      for (let from = 0; from < cols; from++) {
        const count = free[from] ?? 0;
        if (count === 0) continue;
        for (let d = 0; d <= 9; d++) if (from + d > maxSum) rowDropped += count;
      }
      if (rowDropped > 0) {
        dropped += rowDropped;
        t.line(21)
          .say(
            `${plural(rowDropped, 'extension')} of a free prefix went past ${String(maxSum)} and ` +
              `were dropped rather than stored. That is the other half of the saving: the table ` +
              `is only ever ${plural(cols, 'column')} wide however many numbers it stands for.`,
          )
          .note('over the cap');
      }
      t.highlightCell(cells(filled), 'sorted');
      showCost();
      free = next;
      tight = tightNext;
    }

    const spread = free.reduce((a, b) => a + b, 0);
    const answer = spread + (tight === null ? 0 : 1);
    const last: CellRef[] = [];
    for (let s = 0; s < cols; s++) if ((free[s] ?? 0) > 0 || tight === s) last.push([len, s]);
    const earlier = cells(filled).filter(([r]) => r < len);

    t.line(15)
      .say(
        `The bottom row is every number from 0 to ${String(bound)} that survived, sorted by ` +
          `digit sum: ${plural(spread, 'free one', 'free ones')}` +
          `${tight === null ? '' : `, plus ${String(bound)} itself`}. ` +
          `Adding the row up gives ${plural(answer, 'number')}.`,
      )
      .highlightCell(earlier, 'muted');
    t.line(16).highlightCell([], 'sorted');
    t.line(16).highlightCell(last, 'found');
    t.highlightCell([], 'active');
    t.pointer('tight', null);
    t.line(9)
      .say(
        `The teal spine is where the tight state sat in each row: the digits of ` +
          `${String(bound)} itself, and the one prefix the bound ever constrained.`,
      )
      .highlightCell(spine, 'path');
    t.line(17)
      .say(
        `${plural(answer, 'number')} of ${String(bound + 1)} qualify. The table took ` +
          `${plural(work, 'step')} to fill and never grew past ` +
          `${String(rows)}x${String(cols)} cells, because the only thing it has to remember ` +
          `about a prefix is its digit sum and whether it is still tight. Checking the numbers ` +
          `one at a time would have taken ${plural(bound + 1, 'pass', 'passes')}; at ` +
          `N = 10^18 that is the difference between a table and a lifetime.`,
      )
      .note('done');
    t.auxiliary('result', 'map', { answer, dropped });
    showCost();
    return t.finish();
  },
});
