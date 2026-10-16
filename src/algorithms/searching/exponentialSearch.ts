import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSearchInput, searchInputSchema } from './input';
import type { SearchInput } from './types';

const source = `function exponentialSearch(a: number[], target: number): number {
  if (a[0] === target) return 0;
  let bound = 1;
  while (bound < a.length && a[bound] < target)
    bound *= 2;                               // double until the target is passed
  let lo = bound >> 1, hi = Math.min(bound, a.length - 1);
  while (lo <= hi) {                          // then binary search inside
    const mid = Math.floor((lo + hi) / 2);
    if (a[mid] === target) return mid;
    if (a[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
`;

export const exponentialSearch = defineAlgorithm({
  id: 'exponential-search',
  name: 'Exponential search',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(log i)', worst: 'O(log n)' },
    space: 'O(1)',
  },
  tags: ['requires-sorted', 'doubling', 'unbounded'],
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

    let probes = 1;
    t.line(2)
      .say(
        `Binary search has to know where the array ends before it can start. Exponential ` +
          `search does not: it finds a bound by doubling, then searches only inside it. That ` +
          'costs log of where the target actually is, rather than log of the whole length — ' +
          `which is cheaper whenever the answer is near the front. Looking for ` +
          `${String(target)}.`,
      )
      .highlight([0], 'compare');
    t.auxiliary('search', 'map', { target, probes, bound: 1 });

    if (t.get(0) === target) {
      t.line(2)
        .say(`${String(target)} is the very first value, so one look was enough.`)
        .highlight([0], 'found');
      t.highlight([], 'compare');
      t.line(2).auxiliary('search', 'map', { target, probes, found: true, at: 0, 'of values': n });
      return t.finish();
    }

    let bound = 1;
    // Two different searches run one after the other here, and that changeover is the one place
    // in the run a reader can be on either side of: the doubling that brackets the target, then
    // the bisection inside the bracket. Naming each bound would be one label per step.
    let opening = true;
    while (bound < n && t.get(bound) < target) {
      probes++;
      t.line(5).say(
        `${String(t.get(bound))} at index ${String(bound)} is still below ` +
          `${String(target)}, so double the bound to ${String(bound * 2)}.`,
      );
      if (opening) t.phase('doubling');
      opening = false;
      t.highlight([bound], 'compare');
      t.range('bound', 0, Math.min(bound, n - 1));
      t.auxiliary('search', 'map', { target, probes, bound: bound * 2 });
      bound *= 2;
    }
    if (bound < n) probes++;

    let lo = bound >> 1;
    let hi = Math.min(bound, n - 1);
    // Only the right half of the bracket was ruled out unseen. When the doubling ran at all it
    // read 0, 1, 2, ... up to `lo`, every one of them below the target, so that side is ruled
    // out by what those probes saw rather than without looking at it — which is why the clause
    // about it is gated on `lo`, zero being the case where the doubling never ran.
    t.line(6)
      .say(
        bound >= n
          ? `The bound ran past the end of the array, so the search settles on indices ` +
              `${String(lo)} to ${String(hi)} — the last stretch that could hold it.`
          : `${String(t.get(hi))} at index ${String(hi)} is at or past ${String(target)}, so it ` +
              `can only be between indices ${String(lo)} and ${String(hi)}. Nothing past ` +
              `${String(hi)} has been looked at` +
              (lo > 0
                ? `, and the doubling probes that got here all came in below ${String(target)}, ` +
                  `so nothing before index ${String(lo)} can hold it.`
                : '.'),
      )
      .phase('bisect');
    t.range('bound', lo, hi);
    t.highlight([], 'compare');
    t.highlight(
      [
        ...Array.from({ length: lo }, (_, k) => k),
        ...Array.from({ length: n - 1 - hi }, (_, k) => hi + 1 + k),
      ],
      'muted',
    );
    t.pointer('lo', lo);
    t.pointer('hi', hi);

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      probes++;
      t.line(8)
        .say(`Middle of what is left: index ${String(mid)} holds ${String(t.get(mid))}.`)
        .pointer('mid', mid);
      t.highlight([mid], 'compare');
      t.auxiliary('search', 'map', { target, probes, range: `${String(lo)}–${String(hi)}` });

      const value = t.get(mid);
      if (value === target) {
        t.line(9)
          .say(
            `${String(target)} is at index ${String(mid)}, after ${String(probes)} looks at an ` +
              `array of ${String(n)}.`,
          )
          .highlight([mid], 'found');
        t.highlight([], 'compare');
        t.pointer('lo', null);
        t.pointer('hi', null);
        t.pointer('mid', null);
        t.line(9).auxiliary('search', 'map', {
          target,
          probes,
          found: true,
          at: mid,
          'of values': n,
        });
        return t.finish();
      }
      if (value < target) {
        lo = mid + 1;
        t.line(10)
          .say(`${String(value)} is short of ${String(target)}: keep the right half.`)
          .pointer('lo', Math.min(lo, n - 1));
      } else {
        hi = mid - 1;
        t.line(11)
          .say(`${String(value)} overshoots ${String(target)}: keep the left half.`)
          .pointer('hi', Math.max(hi, 0));
      }
    }

    t.line(13)
      .say(`Nothing is left to check, so ${String(target)} is not in the array.`)
      .highlight([], 'compare');
    t.pointer('lo', null);
    t.pointer('hi', null);
    t.pointer('mid', null);
    t.highlight(
      Array.from({ length: n }, (_, k) => k),
      'error',
    );
    t.line(13).auxiliary('search', 'map', { target, probes, found: false, 'of values': n });
    return t.finish();
  },
});
