import { describe, expect, it } from 'vitest';
import { coinChangeGreedy } from '@/algorithms/greedy/coinChangeGreedy';
import { activitySelection } from '@/algorithms/intervals/activitySelection';
import { DAY, greedyPick, intervals, type Rule } from '@/algorithms/intervals/input';
import { minStack } from '@/algorithms/stackQueue/minStack';
import { parseOps } from '@/algorithms/stackQueue/ops';
import { queueCircular } from '@/algorithms/stackQueue/queueCircular';
import { stackArray } from '@/algorithms/stackQueue/stackArray';
import type { ArraySnapshot, Trace, TraceEvent } from '@/engine/trace';

/**
 * Five sentences written for the usual case and printed on every case.
 *
 * Each of these pages states a universal: the rival rules always do worse, the greedy coin rule
 * always spends its small change too early, a pushed minimum is always smaller than the one
 * below, a wrapped queue always sits in two runs, every stack operation always moves an index.
 * Each is true of the input the page's generator draws, and the generators are careful — one of
 * them rejects a draw outright unless both rival rules lose — so the sentences read as settled
 * facts. On the next case along, which the input panel accepts and in three of the five the
 * generator itself reaches, the page prints the same sentence about a run that refutes it: a
 * timetable all three keys take whole, a remainder greedy stranded without ever spending a small
 * coin, a push that ties, a wrap that filled the last free slot, a peek that moves nothing and
 * says so two frames earlier.
 *
 * `claimsTheRunSupports.test.ts` guards sentences that overstated a run; these guard sentences
 * that were never branched. The difference matters to the shape of a test: the fix is a branch,
 * so a test has to reach both sides of it. Every assertion below therefore derives which case the
 * run is in from a model built straight from the definition — the greedy loop under each key, a
 * queue of front and size, a minimum read off the values below — and asserts the branch against
 * that, never the new string against itself. Where the false claim was a cause rather than a
 * relation (the coin page's "spent the small change too early"), the run's own spend is derived
 * and shown to be empty of small change, so the sentence is pinned as false of the trace and not
 * merely as differently worded.
 */

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

/* ------------------------------------------------------------------ activity selection */

type Key = 'finish' | 'start' | 'length';

/**
 * The greedy loop from the definition, under whichever key is being tried. Ties fall back to the
 * order the fields were typed in, which is what the page's own `byId` tie-break amounts to: ids
 * are letters handed out by input position, and a stable sort on the key alone leaves them in it.
 */
function takeBy(key: Key, input: { starts: number[]; ends: number[] }): number {
  const spans = input.starts.map((rawStart, i) => {
    const start = Math.max(0, Math.min(DAY - 1, Math.round(rawStart)));
    const end = Math.round(input.ends[i] ?? start + 1);
    return { start, end: Math.max(start + 1, Math.min(DAY, end)) };
  });
  const rank = (s: { start: number; end: number }): number =>
    key === 'finish' ? s.end : key === 'start' ? s.start : s.end - s.start;
  let free = 0;
  let count = 0;
  for (const span of [...spans].sort((a, b) => rank(a) - rank(b))) {
    if (span.start >= free) {
      count++;
      free = span.end;
    }
  }
  return count;
}

describe('Activity selection: the verdict on the other two keys', () => {
  /** How many of the two rival keys came in strictly below earliest finish. */
  const fellShort = (input: { starts: number[]; ends: number[] }): number => {
    const finish = takeBy('finish', input);
    return [takeBy('start', input), takeBy('length', input)].filter((k) => k < finish).length;
  };

  const closing = (input: { starts: number[]; ends: number[] }): string =>
    messages(activitySelection.run(input)).at(-1) ?? '';

  it('calls the answer worse only where both rival keys got less', () => {
    // A day of activities that never overlap: all three keys take the lot, so there is no worse
    // answer to report. The generator cannot draw this one, and the fields accept it.
    const whole = { starts: [0, 3, 6, 9], ends: [2, 5, 8, 11] };
    expect(fellShort(whole)).toBe(0);
    expect(closing(whole)).toMatch(/same count/);
    expect(closing(whole)).not.toMatch(/worse answer/);

    // Shortest first takes two of the four; earliest start matches earliest finish.
    const one = { starts: [0, 12, 3, 9, 12, 6, 5], ends: [4, 14, 7, 12, 14, 7, 7] };
    expect(fellShort(one)).toBe(1);
    expect(closing(one)).toMatch(/one of the two matched it here and the other fell short/);
    expect(closing(one)).not.toMatch(/worse answer/);

    // And where both rivals do lose, which is every draw the generator keeps, it still says so.
    const both = activitySelection.generateInput(3);
    expect(fellShort(both)).toBe(2);
    expect(closing(both)).toMatch(/worse answer/);
  });

  it('claims the count and not agreement where the keys tie on different sets', () => {
    // Three counts of two, three keys, two different answers: earliest finish and shortest first
    // take A and D, earliest start takes A and C. So the tie branch cannot say the three agree,
    // and the hedge is pinned here against the sets themselves rather than against its wording.
    const split = { starts: [0, 0, 1, 1], ends: [1, 1, 3, 2] };
    const ids = (rule: Rule): string[] =>
      greedyPick(rule, intervals(split))
        .map((item) => item.id)
        .sort();
    expect(fellShort(split)).toBe(0);
    expect(ids('earliest finish')).toEqual(['A', 'D']);
    expect(ids('earliest start')).toEqual(['A', 'C']);
    expect(ids('earliest start')).not.toEqual(ids('earliest finish'));
    expect(ids('earliest start').length).toBe(ids('earliest finish').length);
    expect(closing(split)).toMatch(/same count/);
    expect(closing(split)).toMatch(/not necessarily by picking the same activities/);
    expect(closing(split)).not.toMatch(/The three agree/);
  });

  it('matches the verdict to the counts on every timetable tried', () => {
    const typed = [
      { starts: [0, 3, 6, 9], ends: [2, 5, 8, 11] },
      { starts: [0, 1, 4, 8], ends: [3, 6, 7, 12] },
      { starts: [3, 7, 4, 4, 11, 10, 6, 10], ends: [7, 12, 6, 5, 14, 14, 7, 14] },
      { starts: [0, 12, 3, 9, 12, 6, 5], ends: [4, 14, 7, 12, 14, 7, 7] },
      { starts: [5, 4, 5, 0, 11, 0, 0], ends: [9, 6, 10, 6, 14, 5, 1] },
    ];
    const seeded = Array.from({ length: 24 }, (_, i) => activitySelection.generateInput(i + 1));
    const seen = new Set<number>();
    for (const input of [...typed, ...seeded]) {
      const short = fellShort(input);
      const said = closing(input);
      const label = JSON.stringify(input);
      seen.add(short);
      expect(said.includes('worse answer'), label).toBe(short === 2);
      expect(said.includes('the other fell short'), label).toBe(short === 1);
      expect(said.includes('same count'), label).toBe(short === 0);
    }
    // All three branches are reached, so none of the three passes by never being asked.
    expect([...seen].sort((a, b) => a - b)).toEqual([0, 1, 2]);
  });

  it('says of each rival key that it can be the one to fall short', () => {
    // The one-short branch tells the reader which of the two falls short depends on the
    // timetable. Both directions occur, so the claim is checked rather than assumed.
    expect(takeBy('start', { starts: [5, 4, 5, 0, 11, 0, 0], ends: [9, 6, 10, 6, 14, 5, 1] })).toBe(
      2,
    );
    expect(
      takeBy('length', { starts: [5, 4, 5, 0, 11, 0, 0], ends: [9, 6, 10, 6, 14, 5, 1] }),
    ).toBe(3);
    const other = { starts: [0, 12, 3, 9, 12, 6, 5], ends: [4, 14, 7, 12, 14, 7, 7] };
    expect(takeBy('start', other)).toBe(4);
    expect(takeBy('length', other)).toBe(2);
  });
});

/* ------------------------------------------------------------------ coin change, greedy */

/** The greedy rule from the definition, reporting what it spent and what it could not pay. */
function greedySpend(
  coins: readonly number[],
  amount: number,
): { spent: number[]; left: number; smallest: number } {
  const descending = [...new Set(coins)].sort((a, b) => b - a);
  const spent: number[] = [];
  let left = amount;
  for (const coin of descending) {
    while (coin <= left) {
      spent.push(coin);
      left -= coin;
    }
  }
  return { spent, left, smallest: descending[descending.length - 1] ?? 0 };
}

/** Whether the amount can be paid exactly at all, by the definition of payable. */
function payable(coins: readonly number[], amount: number): boolean {
  const reach = Array.from({ length: amount + 1 }, (_, a) => a === 0);
  for (let a = 1; a <= amount; a++) {
    for (const coin of coins) if (coin <= a && reach[a - coin] === true) reach[a] = true;
  }
  return reach[amount] === true;
}

describe('Coin change: what greedy had already spent when it got stuck', () => {
  const closing = (input: { coins: number[]; amount: number }): string =>
    messages(coinChangeGreedy.run(input)).at(-1) ?? '';

  it('does not blame small change for a remainder it never spent one on', () => {
    const input = { coins: [3, 4], amount: 6 };
    const { spent, left, smallest } = greedySpend(input.coins, input.amount);
    // Greedy took the 4 and stopped: the 3 never fitted the 2 that was left, so there is no
    // early spend of small change anywhere in this run for the sentence to point at.
    expect(spent).toEqual([4]);
    expect(left).toBe(2);
    expect(left).toBeLessThan(smallest);
    const spends = messages(coinChangeGreedy.run(input)).filter((m) => m.startsWith('Take '));
    expect(spends).toEqual(['Take 4; 2 left to pay.']);
    expect(closing(input)).not.toMatch(/small change/);
    expect(closing(input)).toMatch(/remainder below every coin in the set/);
  });

  it('names a remainder below every coin whenever it says greedy got stuck', () => {
    let stuck = 0;
    for (let low = 1; low <= 9; low++) {
      for (let high = low + 1; high <= 12; high++) {
        for (let amount = 1; amount <= 30; amount++) {
          const input = { coins: [low, high], amount };
          const { spent, left, smallest } = greedySpend(input.coins, amount);
          const said = closing(input);
          const label = `${JSON.stringify(input.coins)} for ${String(amount)}`;
          if (left === 0) {
            expect(said, label).not.toMatch(/stuck/);
            continue;
          }
          stuck++;
          // The loop takes each coin while it still fits and `left` only falls, so the remainder
          // it strands is below every denomination — and every coin it did spend is above that
          // remainder. There is no small coin spent too early in any such run.
          expect(left, label).toBeLessThan(smallest);
          for (const coin of spent) expect(coin, label).toBeGreaterThan(left);
          expect(said, label).not.toMatch(/small change/);
          expect(said.includes('The amount is payable'), label).toBe(payable(input.coins, amount));
          expect(said.includes('nothing was missed'), label).toBe(!payable(input.coins, amount));
        }
      }
    }
    expect(stuck).toBeGreaterThan(100);
  });

  it('leaves the two arms that were already true alone', () => {
    // Nothing pays 14 from fours and nines, so there was nothing for greedy to miss.
    expect(payable([4, 9], 14)).toBe(false);
    expect(closing({ coins: [4, 9], amount: 14 })).toMatch(
      /No combination pays 14 exactly, so nothing was missed\./,
    );
    // Here greedy does pay, and is beaten: 4 + 1 + 1 against 3 + 3. It really did spend small
    // change, and the sentence that says so is a different one.
    expect(greedySpend([1, 3, 4], 6).spent).toEqual([4, 1, 1]);
    expect(closing({ coins: [1, 3, 4], amount: 6 })).toMatch(
      /left a remainder that needed more small ones/,
    );
  });
});

/* ------------------------------------------------------------------ min-stack */

/** What each push faced: its value, and the minimum already standing below it. */
function pushesOf(opsText: string): { value: number; below: number | null }[] {
  const stack: number[] = [];
  const out: { value: number; below: number | null }[] = [];
  for (const op of parseOps(opsText, ['push', 'pop', 'getmin'], ['push'])) {
    if (op.name === 'push' && op.value !== undefined) {
      out.push({ value: op.value, below: stack.length === 0 ? null : Math.min(...stack) });
      stack.push(op.value);
    } else if (op.name === 'pop') stack.pop();
  }
  return out;
}

describe('Min-stack: the push that ties the minimum below it', () => {
  const pushSaid = (ops: string): string[] =>
    messages(minStack.run({ ops })).filter((m) => m.startsWith('push('));

  const log = (ops: string): (number | string)[] => {
    const state = minStack.run({ ops }).snapshots.at(-1)?.auxiliary.log?.state;
    return Array.isArray(state) ? (state as (number | string)[]) : [];
  };

  it('calls a tie a tie, and keeps the minimum where a tie leaves it', () => {
    expect(pushesOf('push 5, push 5, getmin')[1]).toEqual({ value: 5, below: 5 });
    expect(pushSaid('push 5, push 5, getmin')[1]).toMatch(/ties the 5 below/);
    expect(pushSaid('push 5, push 5, getmin')[1]).not.toMatch(/smaller than/);
    // The words say the minimum is unchanged and that the tie is recorded again at this depth.
    // Both are claims about state: getMin still answers 5, and still does after one pop.
    expect(log('push 5, push 5, getmin').at(-1)).toBe(5);
    expect(log('push 5, push 5, pop, getmin').at(-1)).toBe(5);
  });

  it('still distinguishes a strict improvement from no change at all', () => {
    expect(pushSaid('push 5, push 2')[1]).toMatch(/smaller than the 5 below/);
    expect(pushSaid('push 2, push 5')[1]).toMatch(/the minimum stays 2/);
  });

  it('picks the branch from the value below it, across seeds and by hand', () => {
    const typed = [
      'push 5, push 5, getmin',
      'push 5, push 2',
      'push 2, push 5',
      'push 7, push 7, push 7, getmin, pop, getmin',
      'push 4, push 9, push 4, pop, pop, getmin',
    ];
    const seeded = Array.from({ length: 40 }, (_, i) => minStack.generateInput(i + 1).ops);
    const branches = new Set<string>();
    for (const ops of [...typed, ...seeded]) {
      const faced = pushesOf(ops);
      const said = pushSaid(ops);
      expect(said.length, ops).toBe(faced.length);
      faced.forEach((push, i) => {
        const message = said[i] ?? '';
        const label = `${ops} :: push ${String(i)}`;
        const { value, below } = push;
        if (below === null) {
          branches.add('empty');
          expect(message, label).toMatch(/onto an empty stack/);
        } else if (value < below) {
          branches.add('smaller');
          expect(message, label).toBe(
            `push(${String(value)}): smaller than the ${String(below)} below, so it becomes the new minimum.`,
          );
        } else if (value === below) {
          branches.add('ties');
          expect(message, label).toMatch(new RegExp(`ties the ${String(below)} below`));
          expect(message, label).not.toMatch(/smaller than/);
        } else {
          branches.add('stays');
          expect(message, label).toMatch(new RegExp(`the minimum stays ${String(below)}`));
        }
      });
    }
    expect([...branches].sort()).toEqual(['empty', 'smaller', 'stays', 'ties']);
  });
});

/* ------------------------------------------------------------------ circular queue */

/** True when the live slots are not one ascending block, which is the gap the page draws. */
const hasGap = (cells: readonly number[]): boolean =>
  [...cells].sort((a, b) => a - b).some((cell, i, all) => i > 0 && cell !== (all[i - 1] ?? 0) + 1);

/** The live slots after each enqueue that fitted, and after the whole run. */
function liveSets(opsText: string, capacity: number): { perEnqueue: number[][]; final: number[] } {
  let front = 0;
  let size = 0;
  const live = (): number[] => Array.from({ length: size }, (_, i) => (front + i) % capacity);
  const perEnqueue: number[][] = [];
  for (const op of parseOps(opsText, ['enqueue', 'dequeue'], ['enqueue'])) {
    if (op.name === 'enqueue') {
      if (size === capacity) continue;
      size++;
      perEnqueue.push(live());
    } else if (size > 0) {
      front = (front + 1) % capacity;
      size--;
    }
  }
  return { perEnqueue, final: live() };
}

describe('Circular queue: the wrap that filled the last free slot', () => {
  // `parseOps` takes any integer, so the value in the sentence can carry a minus sign: a filter
  // that misses those would count no enqueues at all and compare 0 against a page that is right.
  const written = (input: { ops: string; capacity: number }): string[] =>
    messages(queueCircular.run(input)).filter((m) => /^enqueue\(-?\d+\) goes to slot/.test(m));

  it('claims two runs only where there is a gap between them', () => {
    // The wrap here takes the size to the capacity: every slot is live, one block, no gap — and
    // the page's own closing frame says "every slot" of the same state.
    const filled = { ops: 'enqueue 1, enqueue 2, enqueue 3, dequeue, enqueue 4', capacity: 3 };
    const wrap = written(filled).at(-1) ?? '';
    expect([...(liveSets(filled.ops, filled.capacity).perEnqueue.at(-1) ?? [])].sort()).toEqual([
      0, 1, 2,
    ]);
    expect(hasGap([0, 1, 2])).toBe(false);
    expect(wrap).toMatch(/every slot is now live/);
    expect(wrap).not.toMatch(/two runs/);
    expect(messages(queueCircular.run(filled)).at(-1)).toMatch(/held in every slot/);

    // The default ops end five of six slots live, so the wrap there does leave a gap and the
    // clause stays: the fix is a branch, not a deletion.
    const gapped = {
      ops: 'enqueue 4, enqueue 8, enqueue 1, dequeue, dequeue, enqueue 6, enqueue 2, enqueue 9, enqueue 5',
      capacity: 6,
    };
    expect(hasGap(liveSets(gapped.ops, gapped.capacity).perEnqueue.at(-1) ?? [])).toBe(true);
    expect(written(gapped).at(-1)).toMatch(/two runs/);
    expect(messages(queueCircular.run(gapped)).at(-1)).toMatch(/held in two runs/);
  });

  it('says two runs of an enqueue exactly when the live slots are split', () => {
    const inputs = [
      { ops: 'enqueue 1, enqueue 2, enqueue 3, dequeue, enqueue 4', capacity: 3 },
      // The same shape with negative values, which the ops field accepts and the generator never
      // draws: the count below is only a count of what the page said if it reads those too.
      { ops: 'enqueue -1, enqueue -2, enqueue -3, dequeue, enqueue -4', capacity: 3 },
      {
        ops: 'enqueue 4, enqueue 8, enqueue 1, dequeue, dequeue, enqueue 6, enqueue 2, enqueue 9, enqueue 5',
        capacity: 6,
      },
      ...Array.from({ length: 16 }, (_, i) => queueCircular.generateInput(i + 1)),
    ];
    let splits = 0;
    let fills = 0;
    for (const input of inputs) {
      const { perEnqueue, final } = liveSets(input.ops, input.capacity);
      const said = written(input);
      expect(said.length, input.ops).toBe(perEnqueue.length);
      perEnqueue.forEach((cells, i) => {
        const message = said[i] ?? '';
        const label = `${input.ops} :: enqueue ${String(i)}`;
        expect(message.includes('two runs'), label).toBe(hasGap(cells));
        if (hasGap(cells)) splits++;
        if (message.includes('past the end')) {
          expect(message.includes('every slot is now live'), label).toBe(
            cells.length === input.capacity,
          );
          if (cells.length === input.capacity) fills++;
        }
      });
      // The closing frame describes the same live set, so the two frames cannot disagree.
      const closing = messages(queueCircular.run(input)).at(-1) ?? '';
      const expected =
        final.length === 0
          ? 'no slots'
          : final.length === input.capacity
            ? 'every slot'
            : hasGap(final)
              ? 'two runs'
              : 'one run';
      expect(closing, `${input.ops} :: closing`).toMatch(new RegExp(`held in ${expected} of a`));
    }
    // Both sides of the new branch are reached by the inputs above.
    expect(splits).toBeGreaterThan(0);
    expect(fills).toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------ stack on an array */

interface Frame {
  message: string;
  events: TraceEvent<'array'>[];
  before: ArraySnapshot;
  after: ArraySnapshot;
}

/**
 * One frame per narrated step, ending where the next one starts. A step's effects are not all on
 * the event that carries its sentence: `markTop()` and `report()` follow it as events of their
 * own, so a before/after taken at the message event alone would show a push writing a slot and
 * never moving top, and a pop moving nothing at all.
 */
function frames(trace: Trace<'array'>): Frame[] {
  const spoken = trace.events.flatMap((event, i) => (event.message === undefined ? [] : [i]));
  return spoken.map((start, k) => {
    const end = (spoken[k + 1] ?? trace.events.length) - 1;
    return {
      message: trace.events[start]?.message ?? '',
      events: trace.events.slice(start, end + 1),
      before: trace.snapshots[start - 1] ?? trace.initial,
      after: trace.snapshots[end] ?? trace.initial,
    };
  });
}

/**
 * The step's writes, counted off the trace's own `set` events. Reading them out of the values that
 * changed would undercount: `push 0` into a zeroed array, or a push of the value a pop left in the
 * slot, stores a slot and changes nothing, so a page that is right would measure as not writing.
 */
const writes = (frame: Frame): number =>
  frame.events.filter((event) => event.type === 'set').length;

const moves = (frame: Frame): number =>
  (frame.before.pointers.top ?? null) === (frame.after.pointers.top ?? null) ? 0 : 1;

describe('Stack on an array: the operations that move nothing', () => {
  const inputs = [
    { ops: 'push 3, push 7, peek, pop, push 9, push 4, pop, pop', capacity: 6 },
    { ops: 'push 1, push 2, push 3, push 4, peek', capacity: 3 },
    { ops: 'pop, peek, push 1', capacity: 3 },
    // Two pushes that store a value already in the slot: the array starts zeroed and a pop erases
    // nothing. Both are a write the page reports and the snapshots cannot see.
    { ops: 'push 5, pop, push 5', capacity: 3 },
    { ops: 'push 0', capacity: 3 },
    ...Array.from({ length: 12 }, (_, i) => stackArray.generateInput(i + 1)),
  ];

  it('does not credit peek or a refusal with an index move', () => {
    const trace = stackArray.run(inputs[0] ?? { ops: 'push 1', capacity: 3 });
    const peek = frames(trace).find((f) => f.message.startsWith('peek() reads slot'));
    expect(peek).toBeDefined();
    expect(peek === undefined ? -1 : writes(peek)).toBe(0);
    expect(peek === undefined ? -1 : moves(peek)).toBe(0);
    const closing = messages(trace).at(-1) ?? '';
    expect(closing).not.toMatch(/a single index move/);
    expect(closing).toMatch(/peek — like anything refused — moves nothing at all/);
  });

  it('spends on each operation what the closing frame says it spends', () => {
    const kinds = new Set<string>();
    for (const input of inputs) {
      for (const frame of frames(stackArray.run(input))) {
        const label = `${input.ops} :: ${frame.message.slice(0, 32)}`;
        // The bound the sentence opens with, of every step the page narrates.
        expect(writes(frame), label).toBeLessThanOrEqual(1);
        expect(moves(frame), label).toBeLessThanOrEqual(1);
        if (/^push\(\d+\): write it into slot/.test(frame.message)) {
          kinds.add('push');
          expect([writes(frame), moves(frame)], label).toEqual([1, 1]);
        } else if (frame.message.startsWith('pop() returns')) {
          kinds.add('pop');
          expect([writes(frame), moves(frame)], label).toEqual([0, 1]);
        } else if (frame.message.startsWith('peek() reads slot')) {
          kinds.add('peek');
          expect([writes(frame), moves(frame)], label).toEqual([0, 0]);
        } else if (/nowhere to go|on an empty stack/.test(frame.message)) {
          kinds.add('refused');
          expect([writes(frame), moves(frame)], label).toEqual([0, 0]);
        }
      }
    }
    // Each case the sentence names is reached, refusals included.
    expect([...kinds].sort()).toEqual(['peek', 'pop', 'push', 'refused']);
  });
});
