import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateRotatedInput, rotated, rotatedSchema, type RotatedInput } from './input';

const source = `function searchRotated(a: number[], target: number): number {
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (a[mid] === target) return mid;
    if (a[lo] <= a[mid]) {                    // the left half is the sorted one
      if (a[lo] <= target && target < a[mid]) hi = mid - 1;
      else lo = mid + 1;
    } else {                                  // otherwise the right half is
      if (a[mid] < target && target <= a[hi]) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return -1;
}
`;

export const rotatedSearch = defineAlgorithm({
  id: 'rotated-search',
  name: 'Search a rotated sorted array',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(1)',
  },
  tags: ['binary-search', 'rotation', 'pivot'],
  source: { ts: source },
  inputSchema: rotatedSchema(),
  generateInput: (seed) => generateRotatedInput(seed),
  run(input: RotatedInput) {
    const values = rotated(input.values, input.by);
    const t = ArrayTracer.fromValues(values);
    const n = t.size();
    const { target } = input;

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
        `These values were sorted and then rotated, so they rise except for at most one drop, ` +
          'wherever the rotation put it. Binary search normally needs order throughout — but a ' +
          'rotated array still has it almost everywhere. Cut it anywhere and at least one of the ' +
          `two halves is entirely in order, because a single drop cannot be in both. ` +
          `Looking for ${String(target)}.`,
      )
      .pointer('lo', lo);
    t.pointer('hi', hi);

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      probes++;
      t.line(4)
        .say(`Middle of ${String(lo)}–${String(hi)} is index ${String(mid)}.`)
        .pointer('mid', mid);
      t.highlight([mid], 'compare');
      t.range('candidates', lo, hi);
      t.auxiliary('search', 'map', { target, probes, range: `${String(lo)}–${String(hi)}` });

      if (t.get(mid) === target) {
        t.line(5)
          .say(`${String(target)} is at index ${String(mid)}, in ${String(probes)} looks.`)
          .highlight([mid], 'found');
        t.highlight([], 'compare');
        t.pointer('lo', null);
        t.pointer('hi', null);
        t.pointer('mid', null);
        t.line(5).auxiliary('search', 'map', {
          target,
          probes,
          found: true,
          at: mid,
          'of values': n,
        });
        return t.finish();
      }

      const leftSorted = t.get(lo) <= t.get(mid);
      const inLeft = leftSorted && t.get(lo) <= target && target < t.get(mid);
      const inRight = !leftSorted && t.get(mid) < target && target <= t.get(hi);

      if (leftSorted) {
        t.line(6)
          .say(
            `${String(t.get(lo))} at ${String(lo)} is at or below ${String(t.get(mid))} at ` +
              `${String(mid)}, so the left half holds no drop and is plainly in order. That ` +
              'makes it the half worth asking about: does the target fall inside its range?',
          )
          .highlight(
            Array.from({ length: mid - lo + 1 }, (_, k) => lo + k),
            'sorted',
          );
        if (inLeft) {
          for (let k = mid; k <= hi; k++) discarded.push(k);
          hi = mid - 1;
          t.line(7)
            .say(
              `${String(target)} lies between ${String(t.get(lo))} and ${String(t.get(mid))}, ` +
                'so if it is anywhere it is in that ordered half. Drop the rest.',
            )
            .pointer('hi', Math.max(hi, 0));
        } else {
          for (let k = lo; k <= mid; k++) discarded.push(k);
          lo = mid + 1;
          t.line(8)
            .say(
              `${String(target)} is outside that half's range, so it cannot be in the ordered ` +
                'part. Whatever is left must be on the other side.',
            )
            .pointer('lo', Math.min(lo, n - 1));
        }
      } else {
        t.line(9)
          .say(
            `${String(t.get(lo))} at ${String(lo)} is above ${String(t.get(mid))} at ` +
              `${String(mid)}, so the drop is in the left half — which makes the right half ` +
              'the ordered one, and the one to ask about.',
          )
          .highlight(
            Array.from({ length: hi - mid + 1 }, (_, k) => mid + k),
            'sorted',
          );
        if (inRight) {
          for (let k = lo; k <= mid; k++) discarded.push(k);
          lo = mid + 1;
          t.line(10)
            .say(
              `${String(target)} lies between ${String(t.get(mid))} and ${String(t.get(hi))}, ` +
                'so it is in that ordered half if it is anywhere. Drop the rest.',
            )
            .pointer('lo', Math.min(lo, n - 1));
        } else {
          for (let k = mid; k <= hi; k++) discarded.push(k);
          hi = mid - 1;
          t.line(11)
            .say(
              `${String(target)} is outside that half's range, so it must be on the other side ` +
                'if it is anywhere.',
            )
            .pointer('hi', Math.max(hi, 0));
        }
      }
      t.highlight([...discarded], 'muted');
      t.highlight([], 'sorted');
    }

    t.line(14)
      .say(
        `Nothing is left, so ${String(target)} is not here. Every step still halved the range, ` +
          'so the rotation costs nothing beyond one extra comparison per step.',
      )
      .highlight([], 'compare');
    t.pointer('lo', null);
    t.pointer('hi', null);
    t.pointer('mid', null);
    t.highlight(
      Array.from({ length: n }, (_, k) => k),
      'error',
    );
    t.line(14).auxiliary('search', 'map', { target, probes, found: false, 'of values': n });
    return t.finish();
  },
});
