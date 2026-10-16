import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function timSort(a: number[]): number[] {
  const min = minRun(a.length);               // 32 in the real thing; smaller here
  const runs = [];
  for (let i = 0; i < a.length; ) {
    let j = runFrom(a, i);                    // how far it is already in order
    if (j - i < min) {                        // too short to be worth merging
      j = Math.min(a.length, i + min);
      insertionSort(a, i, j);                 // so extend it by hand
    }
    runs.push([i, j]);
    i = j;
  }
  while (runs.length > 1) {                   // merge neighbours until one run is left
    const next = [];
    for (let k = 0; k < runs.length; k += 2)
      next.push(k + 1 < runs.length ? merge(a, runs[k], runs[k + 1]) : runs[k]);
    runs = next;
  }
  return a;
}
`;

/** Small enough that a 16-value array has several runs to merge, rather than one. */
const MIN_RUN = 4;

export const timSort = defineAlgorithm({
  id: 'tim-sort',
  name: 'Tim sort (simplified)',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['comparison', 'stable', 'adaptive', 'hybrid', 'runs'],
  source: { ts: source },
  inputSchema: sortInputSchema({ min: 4, max: 40, default: 16 }),
  generateInput: (seed) => generateSortInput(seed, 16),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    if (n < 2) {
      t.line(2).say('Nothing to do.').note('too small');
      t.markSorted(Array.from({ length: n }, (_, i) => i));
      t.auxiliary('runs', 'map', { found: n, merges: 0 });
      return t.finish();
    }

    let natural = 0;
    let extended = 0;
    let merges = 0;

    t.line(2)
      .say(
        'Real data is rarely shuffled — it arrives in stretches that are already in order. ' +
          'Tim sort looks for those stretches first and merges them, so an array that is ' +
          'nearly sorted costs almost nothing, while a shuffled one costs no more than merge ' +
          'sort.',
      )
      .note('start');

    let runs: [number, number][] = [];
    for (let i = 0; i < n;) {
      // a natural run: ascending, or strictly descending and then reversed
      let j = i + 1;
      if (j < n && t.get(j) < t.get(j - 1)) {
        while (j < n && t.get(j) < t.get(j - 1)) j++;
        if (j - i > 1) {
          t.line(5)
            .say(`Indices ${String(i)}–${String(j - 1)} run downhill, so reverse them in place.`)
            .range('run', i, j - 1);
          for (let lo = i, hi = j - 1; lo < hi; lo++, hi--) t.swap(lo, hi);
        }
      } else {
        while (j < n && t.get(j) >= t.get(j - 1)) j++;
      }
      natural++;
      t.line(5)
        .say(`A run of ${String(j - i)} already in order, from ${String(i)}.`)
        .range('run', i, j - 1);
      t.highlight(
        Array.from({ length: j - i }, (_, k) => i + k),
        'path',
      );

      if (j - i < MIN_RUN && j < n) {
        const to = Math.min(n, i + MIN_RUN);
        t.line(8)
          .say(
            `Only ${String(j - i)} long, which is under the minimum of ${String(MIN_RUN)}. ` +
              `Extend it to ${String(to - i)} with insertion sort — cheap, because the front ` +
              'of it is already sorted.',
          )
          // Emitted, not merely armed: an element already in place moves nothing, so the
          // insertion pass below can emit nothing at all and take this sentence down with it.
          // A range rather than a note: extending a short run happens once per short run, so
          // the scrubber would carry the same words several times over and name no phase.
          .range('run', i, to - 1);
        for (let k = j; k < to; k++) {
          const v = t.get(k);
          let m = k;
          while (m > i && t.get(m - 1) > v) {
            t.line(8).compare(m - 1, m);
            t.swap(m - 1, m);
            m--;
          }
        }
        extended++;
        j = to;
      }

      runs.push([i, j]);
      i = j;
    }
    t.highlight([], 'path');
    t.auxiliary('runs', 'map', { 'natural runs': natural, extended, merges });

    // Two stages: find the runs, then merge them in rounds that halve how many are left. The
    // rounds are the phases, named by how many runs go into each — log₂ of the run count, so a
    // handful however long the array is.
    //
    // This step carries no note of its own. The first round's note says the same number one or
    // two events later — under a percent of the track apart at every size — so a note here
    // would spend a second tick on the same place and the same count, and be the one a narrow
    // axis drops. The first round's tick is what marks the end of run-finding. It also means a
    // run with only one round of merging has a single note and correctly falls back to plain.
    t.line(13)
      .say(
        `${String(runs.length)} ${runs.length === 1 ? 'run' : 'runs'} to work with. Now merge ` +
          'neighbouring pairs, exactly as merge sort does — but starting from runs the data ' +
          'already provided rather than from single values.',
      )
      .highlight([], 'path');

    let round = 0;
    while (runs.length > 1) {
      round++;
      t.line(13)
        .say(
          `Round ${String(round)}: ${String(runs.length)} runs, merged in neighbouring pairs ` +
            `down to ${String(Math.ceil(runs.length / 2))}.`,
        )
        .phase(`${String(runs.length)} runs`);
      const next: [number, number][] = [];
      for (let k = 0; k < runs.length; k += 2) {
        const left = runs[k];
        const right = runs[k + 1];
        if (!left) continue;
        if (!right) {
          next.push(left);
          continue;
        }
        const [lo] = left;
        const [, hi] = right;
        const merged: number[] = [];
        let x = left[0];
        let y = right[0];
        t.line(16)
          .say(
            `Merge ${String(left[0])}–${String(left[1] - 1)} with ${String(y)}–${String(hi - 1)}.`,
          )
          .range('merging', lo, hi - 1);
        while (x < left[1] && y < hi) {
          t.line(16).compare(x, y);
          if (t.get(x) <= t.get(y)) merged.push(t.get(x++));
          else merged.push(t.get(y++));
        }
        while (x < left[1]) merged.push(t.get(x++));
        while (y < hi) merged.push(t.get(y++));
        for (let m = 0; m < merged.length; m++) t.set(lo + m, merged[m] ?? 0);
        merges++;
        next.push([lo, hi]);
        t.auxiliary('runs', 'map', { 'natural runs': natural, extended, merges });
      }
      runs = next;
    }

    t.line(19)
      .say(
        `Sorted from ${String(natural)} natural ${natural === 1 ? 'run' : 'runs'} in ` +
          `${String(merges)} ${merges === 1 ? 'merge' : 'merges'}` +
          (extended > 0
            ? `, after extending ${String(extended)} of them to the minimum length.`
            : ', with every run already long enough.') +
          ' On data that arrives in order this finds one run and stops; that is why it is the ' +
          'sort in Python and Java rather than plain merge sort.',
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    t.highlight([], 'compare');
    t.line(19).auxiliary('runs', 'map', {
      'natural runs': natural,
      extended,
      merges,
      'of values': n,
    });
    return t.finish();
  },
});
