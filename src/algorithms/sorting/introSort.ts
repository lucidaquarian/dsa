import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function introSort(a, lo, hi, depth) {
  if (hi - lo + 1 <= SMALL) return insertionSort(a, lo, hi);
  if (depth === 0) return heapSort(a, lo, hi);  // quicksort is going badly: bail out
  const p = partition(a, lo, hi);               // Lomuto, last value as pivot
  introSort(a, lo, p - 1, depth - 1);
  introSort(a, p + 1, hi, depth - 1);
}

function sort(a: number[]): number[] {
  introSort(a, 0, a.length - 1, 2 * Math.floor(Math.log2(a.length)));
  return a;
}
`;

const SMALL = 4;

/**
 * Half the seeds give a sorted or nearly sorted array. That is the input Lomuto partitioning
 * handles worst — every pivot is the largest value left, so the recursion goes n deep — and
 * without it the depth limit would never fire and the page would never show its point.
 */
function generateIntroInput(seed: number, size = 16): SortInput {
  const rng = createRng(seed);
  const values = Array.from({ length: size }, () => rng.int(1, 99));
  if (rng.next() < 0.5) return { values };
  values.sort((x, y) => x - y);
  const swaps = rng.int(0, 2);
  for (let s = 0; s < swaps; s++) {
    const i = rng.int(0, size - 1);
    const j = rng.int(0, size - 1);
    const vi = values[i] ?? 0;
    values[i] = values[j] ?? 0;
    values[j] = vi;
  }
  return { values };
}

export const introSort = defineAlgorithm({
  id: 'intro-sort',
  name: 'Intro sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(log n)',
  },
  tags: ['comparison', 'hybrid', 'in-place', 'unstable', 'guaranteed'],
  source: { ts: source },
  inputSchema: sortInputSchema({ min: 4, max: 40, default: 16 }),
  generateInput: (seed) => generateIntroInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    if (n < 2) {
      t.line(2).say('Nothing to do.').note('too small');
      t.markSorted(Array.from({ length: n }, (_, i) => i));
      t.auxiliary('work', 'map', { partitions: 0, 'fell back to heapsort': 0 });
      return t.finish();
    }

    const limit = 2 * Math.floor(Math.log2(n));
    let partitions = 0;
    let heapFallbacks = 0;
    let smallRuns = 0;
    let deepest = 0;

    t.line(2)
      .say(
        `Quick sort is fast on average and quadratic at worst. Heap sort is never quadratic ` +
          `and always slower in practice. Intro sort starts with quick sort and watches how ` +
          `deep it is going: past ${String(limit)} levels — twice log₂ of ${String(n)} — it ` +
          'switches to heap sort for that stretch and takes the guarantee.',
      )
      .note('start');

    const insertion = (lo: number, hi: number): void => {
      smallRuns++;
      t.line(2)
        .say(`${plural(hi - lo + 1, 'value')} left here, which is small enough to just insert.`)
        .range('here', lo, hi);
      for (let i = lo + 1; i <= hi; i++) {
        const v = t.get(i);
        let j = i;
        while (j > lo && t.get(j - 1) > v) {
          t.line(2).compare(j - 1, j);
          t.swap(j - 1, j);
          j--;
        }
      }
      t.markSorted(Array.from({ length: hi - lo + 1 }, (_, k) => lo + k));
    };

    const heap = (lo: number, hi: number): void => {
      heapFallbacks++;
      const size = hi - lo + 1;
      t.line(3)
        .say(
          `The recursion has run ${String(limit)} levels deep on this stretch, which means the ` +
            'pivots have been poor. Rather than risk quadratic time, sort these ' +
            `${String(size)} with heap sort, which cannot be worse than n log n.`,
        )
        .range('here', lo, hi);
      const sift = (start: number, count: number): void => {
        let root = start;
        for (;;) {
          const child = 2 * root + 1;
          if (child >= count) break;
          let biggest = child;
          if (child + 1 < count && t.get(lo + child + 1) > t.get(lo + child)) biggest = child + 1;
          t.line(3).compare(lo + root, lo + biggest);
          if (t.get(lo + root) >= t.get(lo + biggest)) break;
          t.swap(lo + root, lo + biggest);
          root = biggest;
        }
      };
      for (let start = Math.floor(size / 2) - 1; start >= 0; start--) sift(start, size);
      for (let end = size - 1; end > 0; end--) {
        t.swap(lo, lo + end);
        sift(0, end);
      }
      t.markSorted(Array.from({ length: size }, (_, k) => lo + k));
    };

    const sort = (lo: number, hi: number, depth: number, level: number): void => {
      if (lo > hi) return;
      deepest = Math.max(deepest, level);
      if (hi - lo + 1 <= SMALL) {
        insertion(lo, hi);
        return;
      }
      if (depth === 0) {
        heap(lo, hi);
        return;
      }
      const pivot = t.get(hi);
      partitions++;
      t.line(4)
        .say(`Partition ${String(lo)}–${String(hi)} around the last value, ${String(pivot)}.`)
        .range('here', lo, hi);
      t.highlight([hi], 'active');
      let i = lo;
      for (let j = lo; j < hi; j++) {
        t.line(4).compare(j, hi);
        if (t.get(j) <= pivot) {
          if (i !== j) t.swap(i, j);
          i++;
        }
      }
      t.swap(i, hi);
      t.highlight([], 'active');
      t.markSorted([i]);
      t.auxiliary('work', 'map', {
        partitions,
        'fell back to heapsort': heapFallbacks,
        'small runs inserted': smallRuns,
        'depth limit': limit,
      });
      sort(lo, i - 1, depth - 1, level + 1);
      sort(i + 1, hi, depth - 1, level + 1);
    };

    sort(0, n - 1, limit, 1);

    t.line(11)
      .say(
        `Sorted with ${String(partitions)} partitions, ${String(smallRuns)} small stretches ` +
          `finished by insertion, and ${String(heapFallbacks)} ` +
          `${heapFallbacks === 1 ? 'stretch' : 'stretches'} handed to heap sort. ` +
          (heapFallbacks > 0
            ? 'The fallback fired, which is exactly what stops this input being quadratic.'
            : 'The pivots held up, so quick sort did the work and the guarantee cost nothing.'),
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    t.highlight([], 'compare');
    t.line(11).auxiliary('work', 'map', {
      partitions,
      'fell back to heapsort': heapFallbacks,
      'small runs inserted': smallRuns,
      'depth limit': limit,
      'deepest reached': deepest,
    });
    return t.finish();
  },
});
