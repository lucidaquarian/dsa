import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateMajorityInput, majoritySchema, type PlainArrayInput } from './input';

const source = `function majority(a: number[]): number | null {
  let candidate = a[0], count = 0;
  for (const v of a) {                      // pass one: pair off and cancel
    if (count === 0) candidate = v;
    count += v === candidate ? 1 : -1;
  }
  let seen = 0;                             // pass two: the vote only proposes
  for (const v of a) if (v === candidate) seen++;
  return seen * 2 > a.length ? candidate : null;
}
`;

export const majorityVote = defineAlgorithm({
  id: 'majority-vote',
  name: 'Boyer-Moore majority vote',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['majority', 'cancellation', 'linear', 'constant-space'],
  source: { ts: source },
  inputSchema: majoritySchema(),
  generateInput: (seed) => generateMajorityInput(seed),
  run(input: PlainArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();

    if (n === 0) {
      t.line(2).say('An empty array has no majority.').note('empty');
      t.auxiliary('tally', 'map', { majority: 'none' });
      return t.finish();
    }

    let candidate = t.get(0);
    let count = 0;

    t.line(2)
      .say(
        'A value held by more than half the array survives being paired off against every ' +
          'other value. One counter is enough to do that pairing without ever storing a tally ' +
          'per value.',
      )
      .auxiliary('vote', 'map', { candidate: '-', count: 0 });

    /**
     * One bar marked at a time, in the colour of what just happened: a fresh candidate, a
     * vote for it, or a vote against. A highlight replaces the ids for its style rather than
     * adding to them, so the two styles not chosen have to be sent empty — otherwise each
     * leaves a marker stranded further back in the array.
     */
    const markOnly = (i: number, style: 'active' | 'sorted' | 'swap'): void => {
      for (const s of ['active', 'sorted', 'swap'] as const) t.highlight(s === style ? [i] : [], s);
    };

    for (let i = 0; i < n; i++) {
      const value = t.get(i);
      if (count === 0) {
        candidate = value;
        count = 1;
        t.line(4).say(
          `The count is back to zero, so everything so far has cancelled out. Start again ` +
            `with ${String(value)} as the candidate.`,
        );
        // The two passes are the run's phases, and the second is the point of the page: the
        // vote only proposes a candidate, and nothing but a recount can confirm one.
        if (i === 0) t.phase('the vote');
        markOnly(i, 'active');
      } else if (value === candidate) {
        count++;
        t.line(5).say(
          `Another ${String(value)}, which backs the candidate: the count rises to ` +
            `${String(count)}.`,
        );
        markOnly(i, 'sorted');
      } else {
        count--;
        t.line(5).say(
          `${String(value)} is not ${String(candidate)}, so the two cancel and the count ` +
            `falls to ${String(count)}.`,
        );
        markOnly(i, 'swap');
      }
      t.pointer('i', i);
      t.auxiliary('vote', 'map', { candidate, count });
    }

    t.line(7)
      .say(
        `The vote leaves ${String(candidate)} standing, but standing is not the same as ` +
          'winning: an array with no majority at all still leaves something behind. Counting it ' +
          'properly takes a second pass.',
      )
      .phase('the count');
    t.highlight([], 'active');
    t.highlight([], 'swap');
    t.highlight([], 'sorted');
    t.pointer('i', null);

    let seen = 0;
    const at: number[] = [];
    for (let i = 0; i < n; i++) {
      if (t.get(i) === candidate) {
        seen++;
        at.push(i);
      }
      t.line(8)
        .say(`Counting ${String(candidate)}: ${String(seen)} so far out of ${String(i + 1)}.`)
        .highlight(at, 'found');
      t.pointer('i', i);
      t.auxiliary('tally', 'map', { of: candidate, seen, needed: Math.floor(n / 2) + 1 });
    }

    const wins = seen * 2 > n;
    t.line(9)
      .say(
        wins
          ? `${String(candidate)} appears ${String(seen)} times out of ${String(n)}, which is ` +
              'more than half, so it is the majority.'
          : `${String(candidate)} appears only ${String(seen)} times out of ${String(n)}. That ` +
              'is not more than half, so this array has no majority — and the vote alone would ' +
              'have claimed one.',
      )
      .highlight(wins ? at : [], 'found');
    // a losing candidate still gets marked: an empty finish would leave both the picture and
    // the spoken description saying nothing at all about how the run ended
    t.highlight(wins ? [] : at, 'error');
    t.pointer('i', null);
    // the verdict joins the tally rather than opening a third panel: two fill the space, and
    // a third pushed the answer itself out of view
    t.line(9).auxiliary('tally', 'map', {
      of: candidate,
      seen,
      needed: Math.floor(n / 2) + 1,
      majority: wins ? candidate : 'none',
    });
    return t.finish();
  },
});
