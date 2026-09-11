import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { flagSchema, generateFlagInput, type PlainArrayInput } from './input';

const source = `const LOW = 1, HIGH = 3;

function threeWayPartition(a: number[]): number[] {
  let lo = 0, mid = 0, hi = a.length - 1;
  while (mid <= hi) {
    if (a[mid] === LOW) {
      [a[lo], a[mid]] = [a[mid], a[lo]];      // a low: send it to the low band
      lo++; mid++;
    } else if (a[mid] === HIGH) {
      [a[mid], a[hi]] = [a[hi], a[mid]];      // a high: send it to the high band
      hi--;                                   // mid stays: the value swapped in is unseen
    } else {
      mid++;                                  // already in the middle band
    }
  }
  return a;
}
`;

/**
 * The three bands are painted in the flag's own colours rather than the app's usual
 * settled-state styles: red below, white in the middle, blue above. Each style names exactly
 * one band on this page and is never also used for a passing action, so nothing collides.
 */
const LOW_BAND = 'swap';
const MIDDLE_BAND = 'muted';
const HIGH_BAND = 'compare';

/** The three values themselves, matching the constants at the top of the displayed source. */
const LOW = 1;
const HIGH = 3;

export const dutchFlag = defineAlgorithm({
  id: 'dutch-flag',
  name: 'Dutch national flag (3-way partition)',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['partition', 'three-way', 'linear', 'in-place', 'unstable'],
  source: { ts: source },
  inputSchema: flagSchema(),
  generateInput: (seed) => generateFlagInput(seed),
  run(input: PlainArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    let lo = 0;
    let mid = 0;
    let hi = n - 1;

    /**
     * A pointer that has walked off the array is shown nowhere rather than at an index that does
     * not exist. The partition ends with `mid` one past `hi`, which is how it knows it is done —
     * so on an array of all lows `mid` reaches `n`, and on all highs `hi` reaches -1. The tracer
     * validates the index it is given, so those two legal inputs threw: `[1,1,1]` raised "Array
     * index 3 out of bounds (length 3)" and `[3,3,3]` raised index -1. The page is labelled
     * "Values (1, 2 or 3)" and typing three of the same is the obvious thing to try.
     */
    const at = (i: number): number | null => (i >= 0 && i < n ? i : null);

    /** Each band as it now stands. A highlight replaces the ids for its style, so all three
     * have to be re-sent whenever a boundary moves. */
    const paint = (): void => {
      t.highlight(
        Array.from({ length: lo }, (_, i) => i),
        LOW_BAND,
      );
      t.highlight(
        Array.from({ length: Math.max(0, mid - lo) }, (_, i) => lo + i),
        MIDDLE_BAND,
      );
      t.highlight(
        Array.from({ length: n - 1 - hi }, (_, i) => hi + 1 + i),
        HIGH_BAND,
      );
    };

    if (n === 0) {
      t.line(4).say('An empty array is already partitioned.').note('empty');
      t.auxiliary('bands', 'map', { low: 0, middle: 0, high: 0 });
      return t.finish();
    }

    t.line(4)
      .say(
        'Three values, one pass, no extra space. Everything below `lo` is settled low, ' +
          'everything above `hi` is settled high, and `mid` is the one value being looked at. ' +
          'The stretch from `mid` to `hi` has not been seen yet.',
      )
      .pointer('lo', lo);
    t.pointer('mid', mid);
    t.pointer('hi', hi);

    while (mid <= hi) {
      const value = t.get(mid);
      if (value === LOW) {
        t.line(7).say(`${String(value)} is a low, so swap it down to the low band.`);
        if (lo !== mid) t.swap(lo, mid);
        lo++;
        mid++;
        t.pointer('lo', at(lo));
        t.pointer('mid', at(mid));
      } else if (value === HIGH) {
        t.line(10).say(
          `${String(value)} is a high, so swap it up to the high band. ` +
            '`mid` does not move: whatever came back from the top has not been looked at yet.',
        );
        t.swap(mid, hi);
        hi--;
        t.pointer('hi', at(hi));
      } else {
        t.line(13).say(`${String(value)} is already in the middle band, so just step past it.`);
        mid++;
        t.pointer('mid', at(mid));
      }
      paint();
    }

    const counts = [LOW, 2, HIGH].map((v) => t.values().filter((x) => x === v).length);
    t.line(16)
      .say(
        `Sorted into ${String(counts[0] ?? 0)} lows, ${String(counts[1] ?? 0)} middles and ` +
          `${String(counts[2] ?? 0)} highs. Every value was looked at once, and the two ` +
          'boundaries only ever moved towards each other, so one pass was enough.',
      )
      .pointer('lo', null);
    t.pointer('mid', null);
    t.pointer('hi', null);
    paint();
    t.line(16).auxiliary('bands', 'map', {
      low: counts[0] ?? 0,
      middle: counts[1] ?? 0,
      high: counts[2] ?? 0,
    });
    return t.finish();
  },
});
