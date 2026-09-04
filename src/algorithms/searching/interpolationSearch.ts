import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSearchInput, searchInputSchema } from './input';
import type { SearchInput } from './types';

const source = `function interpolationSearch(a: number[], target: number): number {
  let lo = 0, hi = a.length - 1;
  while (lo <= hi && target >= a[lo] && target <= a[hi]) {
    if (a[hi] === a[lo]) return a[lo] === target ? lo : -1;
    const span = a[hi] - a[lo];                 // how much value the range covers
    const guess = lo + Math.floor(((target - a[lo]) * (hi - lo)) / span);
    if (a[guess] === target) return guess;
    if (a[guess] < target) lo = guess + 1;
    else hi = guess - 1;
  }
  return -1;
}
`;

export const interpolationSearch = defineAlgorithm({
  id: 'interpolation-search',
  name: 'Interpolation search',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(log log n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['requires-sorted', 'requires-uniform', 'estimation'],
  source: { ts: source },
  inputSchema: searchInputSchema(true),
  generateInput: (seed) => generateSearchInput(seed, true),
  run(input: SearchInput) {
    const t = ArrayTracer.fromValues(input.values);
    const { target } = input;
    const n = t.size();

    if (n === 0) {
      t.line(2).say('An empty array holds nothing to find.').note('empty');
      t.auxiliary('search', 'map', { target, found: false });
      return t.finish();
    }

    let lo = 0;
    let hi = n - 1;
    let probes = 0;
    const discarded: number[] = [];

    t.line(2)
      .say(
        `Binary search always guesses the middle, which ignores what the values say. Looking ` +
          `for ${String(target)} in a range running from ${String(t.get(0))} to ` +
          `${String(t.get(n - 1))}, a better guess is available: assume the values rise evenly ` +
          'and work out where it would land.',
      )
      .pointer('lo', lo);
    t.pointer('hi', hi);
    t.auxiliary('search', 'map', { target, probes: 0, range: `${String(lo)}–${String(hi)}` });

    while (lo <= hi && target >= t.get(lo) && target <= t.get(hi)) {
      const low = t.get(lo);
      const high = t.get(hi);
      if (high === low) {
        probes++;
        const hit = low === target;
        t.line(4)
          .say(
            hit
              ? `The range has flattened to one value and it is the target, at index ` +
                  `${String(lo)}.`
              : 'The range has flattened to a single value that is not the target, so the ' +
                  'estimate has nothing left to work with.',
          )
          .highlight([lo], hit ? 'found' : 'error');
        t.highlight([], 'compare');
        t.pointer('lo', null);
        t.pointer('hi', null);
        t.line(4).auxiliary('search', 'map', {
          target,
          probes,
          found: hit,
          ...(hit ? { at: lo } : {}),
        });
        return t.finish();
      }

      const span = high - low;
      const guess = lo + Math.floor(((target - low) * (hi - lo)) / span);
      probes++;
      t.line(6)
        .say(
          `Between index ${String(lo)} holding ${String(low)} and index ${String(hi)} holding ` +
            `${String(high)}, ${String(target)} sits about ` +
            `${String(Math.round(((target - low) / span) * 100))}% of the way along. That points ` +
            `at index ${String(guess)}.`,
        )
        .pointer('guess', guess);
      t.highlight([guess], 'compare');
      t.auxiliary('search', 'map', {
        target,
        probes,
        range: `${String(lo)}–${String(hi)}`,
        guess,
      });

      const value = t.get(guess);
      if (value === target) {
        t.line(7)
          .say(
            `${String(value)} is the target, at index ${String(guess)}, after ` +
              `${String(probes)} ${probes === 1 ? 'look' : 'looks'}.`,
          )
          .highlight([guess], 'found');
        t.highlight([], 'compare');
        t.pointer('lo', null);
        t.pointer('hi', null);
        t.pointer('guess', null);
        t.line(7).auxiliary('search', 'map', {
          target,
          probes,
          found: true,
          at: guess,
          'of values': n,
        });
        return t.finish();
      }

      if (value < target) {
        for (let k = lo; k <= guess; k++) discarded.push(k);
        lo = guess + 1;
        t.line(8)
          .say(`${String(value)} is short of ${String(target)}, so look further right.`)
          .highlight([...discarded], 'muted');
        t.pointer('lo', Math.min(lo, n - 1));
      } else {
        for (let k = guess; k <= hi; k++) discarded.push(k);
        hi = guess - 1;
        t.line(9)
          .say(`${String(value)} overshoots ${String(target)}, so look further left.`)
          .highlight([...discarded], 'muted');
        t.pointer('hi', Math.max(hi, 0));
      }
    }

    t.line(11)
      .say(
        `${String(target)} is outside what the remaining range covers, so it is not in the ` +
          'array. On evenly spread values this takes about log log n looks — but the estimate ' +
          'is only as good as that assumption, and on clustered values it degrades to looking ' +
          'at everything.',
      )
      .highlight([], 'compare');
    t.pointer('lo', null);
    t.pointer('hi', null);
    t.pointer('guess', null);
    t.highlight(
      Array.from({ length: n }, (_, k) => k),
      'error',
    );
    t.line(11).auxiliary('search', 'map', { target, probes, found: false, 'of values': n });
    return t.finish();
  },
});
