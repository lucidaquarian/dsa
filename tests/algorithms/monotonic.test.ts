import { describe, expect, it } from 'vitest';
import { explainers } from '@content/index';
import { largestRectangle } from '@/algorithms/arrays/largestRectangle';
import { generateHeights, generateWindowInput } from '@/algorithms/arrays/monotonicInput';
import { nextGreaterElement } from '@/algorithms/arrays/nextGreater';
import { slidingWindowMax } from '@/algorithms/arrays/slidingWindowMax';
import { sourceLines } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : {};
};

const list = (trace: Trace<'array'>, name: string): unknown[] => {
  const state = last(trace).auxiliary[name]?.state;
  return Array.isArray(state) ? state : [];
};

/** Every sentence a page puts on screen, in order. */
const messages = (trace: Trace<'array'>): string[] =>
  trace.events.flatMap((event) => (event.message === undefined ? [] : [event.message]));

/** The waiting stack as the panel draws it, bottom first, once per frame that shows one. */
const waitingPanels = (trace: Trace<'array'>): number[][] =>
  trace.snapshots.flatMap((s) => (s.aux !== null && s.aux.length > 0 ? [s.aux] : []));

/** The text after `//` on a line of displayed code, source or pseudocode alike. */
const comment = (line: string): string => /\/\/\s*(.+)$/.exec(line)?.[1]?.trim() ?? '';

/** The O(n²) definition: scan right for the first larger value. */
const bruteNextGreater = (a: readonly number[]): (number | string)[] =>
  a.map((v, i) => {
    for (let j = i + 1; j < a.length; j++) if ((a[j] ?? 0) > v) return a[j] ?? 0;
    return '—';
  });

/** The O(n²) definition: every span, limited by its shortest bar. */
function bruteRectangle(h: readonly number[]): number {
  let best = 0;
  for (let i = 0; i < h.length; i++) {
    let lowest = Infinity;
    for (let j = i; j < h.length; j++) {
      lowest = Math.min(lowest, h[j] ?? 0);
      best = Math.max(best, lowest * (j - i + 1));
    }
  }
  return best;
}

/** The O(nk) definition: rescan each window. */
const bruteWindowMax = (a: readonly number[], k: number): number[] =>
  a.slice(k - 1).map((_, i) => Math.max(...a.slice(i, i + k)));

describe('Next greater element', () => {
  it('agrees with a scan to the right, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = generateHeights(seed);
      expect(list(nextGreaterElement.run(input), 'answers'), `seed ${seed}`).toEqual(
        bruteNextGreater(input.values),
      );
    }
  });

  it('pushes each index once and pops each at most once', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateHeights(seed);
      const work = panel(nextGreaterElement.run(input), 'work');
      expect(work.pushes, `seed ${seed}`).toBe(input.values.length);
      expect(Number(work.pops), `seed ${seed}`).toBeLessThanOrEqual(input.values.length);
      expect(Number(work.pops) + Number(work['never beaten']), `seed ${seed}`).toBe(
        input.values.length,
      );
    }
  });

  it('handles a run that only climbs and one that only falls', () => {
    expect(list(nextGreaterElement.run({ values: [1, 2, 3, 4] }), 'answers')).toEqual([
      2,
      3,
      4,
      '—',
    ]);
    expect(list(nextGreaterElement.run({ values: [4, 3, 2, 1] }), 'answers')).toEqual([
      '—',
      '—',
      '—',
      '—',
    ]);
  });

  it('treats an equal value as not greater', () => {
    expect(list(nextGreaterElement.run({ values: [2, 2, 3] }), 'answers')).toEqual([3, 3, '—']);
  });

  /**
   * The pops run while the top is strictly smaller, so an equal value is left standing and the
   * waiting stack is non-increasing, never strictly decreasing. The page called it decreasing and
   * printed the stack joined with `>`, which on three of its own default seeds — seed 1 among
   * them — showed the reader `20 > 20` and called that a decrease. The chain has to hold for the
   * values it names, and the claim about the order has to be the non-strict one.
   */
  it('prints a waiting stack that holds, and never calls it decreasing', () => {
    let ties = 0;
    // Seed 1 and seed 4 of the page's own generator, plus the smallest input that stacks a pair.
    for (const values of [
      [13, 1, 11, 20, 6, 13, 15, 9, 20, 10],
      [19, 7, 5, 2, 5, 11, 2, 20, 13, 14],
      [5, 5, 3],
    ]) {
      for (const message of messages(nextGreaterElement.run({ values }))) {
        expect(message, message).not.toMatch(/decreasing|larger still/);
        const chain = /reads (.*?) from the bottom up/.exec(message)?.[1];
        if (chain === undefined) continue;
        expect(chain, message).not.toMatch(/>/);
        const read = chain.split(' ≥ ').map(Number);
        read.forEach((v, k) => {
          if (k === 0) return;
          const below = read[k - 1] ?? 0;
          expect(below, chain).toBeGreaterThanOrEqual(v);
          if (below === v) ties++;
        });
      }
    }
    expect(ties, 'no equal pair was ever stacked, so nothing was pinned').toBeGreaterThan(0);
  });

  /** With equal values stacked, what sits under the top is equal to it, not larger than it. */
  it('does not claim the values under the top are strictly larger', () => {
    const said = messages(nextGreaterElement.run({ values: [5, 5, 3] }));
    expect(said.filter((m) => m.includes('on top of the stack')).at(-1)).toContain(
      'everything under it is at least as large',
    );
    expect(said.filter((m) => m.includes('waits in turn')).at(-1)).toContain(
      'an equal value is not a greater one',
    );
  });

  /**
   * The waiting panel is the invariant, so the invariant is measured off the panel rather than
   * read off the page. Popping on a strict `<` leaves the largest value at the bottom with
   * nothing bigger above it — the orientation the explainer once had inverted, calling the
   * survivors "decreasing downwards" — and leaves equal values standing together, which is what
   * makes "decreasing" the wrong word at any orientation. Ties are rare: of the twelve default
   * seeds only 1, 4 and 11 stack a pair, so the count is taken across the whole sweep and
   * guaranteed by hand inputs rather than left to seed luck. It also fires if anyone settles the
   * mismatch by relaxing the pop test to `<=`, which would make a tie impossible.
   */
  it('stacks the largest at the bottom and lets equal values stand', () => {
    let frames = 0;
    let ties = 0;
    for (const values of [
      ...Array.from({ length: 12 }, (_, s) => generateHeights(s + 1).values),
      [5, 5, 3],
      [3, 3, 3, 3],
      [1, 2, 3, 4],
    ]) {
      for (const panel of waitingPanels(nextGreaterElement.run({ values }))) {
        const where = `[${values.join(',')}] frame ${panel.join(' ')}`;
        frames++;
        expect(panel[0], `${where}: the bottom is not the largest`).toBe(Math.max(...panel));
        panel.forEach((v, k) => {
          if (k === 0) return;
          const below = panel[k - 1] ?? 0;
          expect(below, `${where}: increases upwards`).toBeGreaterThanOrEqual(v);
          if (below === v) ties++;
        });
      }
    }
    expect(frames, 'no waiting stack was ever drawn').toBeGreaterThan(0);
    expect(ties, 'no equal pair was ever stacked, so non-strictness is not pinned').toBeGreaterThan(
      0,
    );
  });

  /**
   * The same claim in the Learn tab, where it outlived the fix to the code: the explainer had the
   * survivors "necessarily decreasing" and its pseudocode comment had them "decreasing
   * downwards", both refuted by the panel above — ties happen, and the largest sits at the
   * bottom. Only the wording can be held against a wording revert, so the paragraph is held to
   * the direction the panel shows and to no claim of a decrease at all, which also rules out the
   * half-fix "decreasing upwards". The pseudocode comment is held to the displayed source's own
   * instead of to a phrase, since the two tabs agreeing is the point.
   */
  it('explains the waiting stack the way the panel behaves', () => {
    const explainer = explainers['next-greater-element'] ?? '';
    const survivors = explainer.split(/\n{2,}/).filter((p) => p.includes('survivors'));
    expect(survivors.length, 'the explainer no longer describes the survivors').toBe(1);
    const paragraph = survivors[0] ?? '';
    expect(paragraph, 'the survivors are not read bottom-up and non-strictly').toMatch(
      /never increases? from the bottom up/,
    );
    expect(
      paragraph,
      'the survivors are called decreasing, which a stacked tie refutes',
    ).not.toMatch(/decreasing/);
    const declaration = comment(sourceLines(nextGreaterElement.source.ts)[2] ?? '');
    expect(declaration, 'the displayed source no longer says which way the values run').toMatch(
      /never increasing upwards/,
    );
    const pseudocode = explainer.split('\n').find((l) => l.includes('stack ← empty')) ?? '';
    expect(comment(pseudocode), 'the pseudocode and the displayed source disagree').toBe(
      declaration,
    );
  });
});

describe('Largest rectangle in a histogram', () => {
  it('agrees with checking every span, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = generateHeights(seed);
      expect(panel(largestRectangle.run(input), 'result').area, `seed ${seed}`).toBe(
        bruteRectangle(input.values),
      );
    }
  });

  /**
   * The width is the classic error: it reaches from just past the left-hand barrier to just
   * before the current bar, counting everything between, not merely the run that was stacked.
   * These are cases where the two differ.
   */
  it('measures the width across bars that were already popped', () => {
    // The 1 spreads over all five; the 5 and 6 make 10; the best is 2 × 5 = 10 either way.
    expect(panel(largestRectangle.run({ values: [2, 1, 5, 6, 2, 3] }), 'result').area).toBe(10);
    expect(panel(largestRectangle.run({ values: [6, 2, 5, 4, 5, 1, 6] }), 'result').area).toBe(12);
  });

  it('reports a width and height that multiply to the area it claims', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const result = panel(largestRectangle.run(generateHeights(seed)), 'result');
      expect(Number(result.width) * Number(result.height), `seed ${seed}`).toBe(
        Number(result.area),
      );
    }
  });

  it('copes with flat, rising and falling histograms', () => {
    expect(panel(largestRectangle.run({ values: [3, 3, 3] }), 'result').area).toBe(9);
    expect(panel(largestRectangle.run({ values: [1, 2, 3, 4] }), 'result').area).toBe(6);
    expect(panel(largestRectangle.run({ values: [4, 3, 2, 1] }), 'result').area).toBe(6);
    expect(panel(largestRectangle.run({ values: [7] }), 'result').area).toBe(7);
  });
});

describe('Sliding window maximum', () => {
  it('agrees with rescanning each window, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = generateWindowInput(seed);
      expect(list(slidingWindowMax.run(input), 'maxima'), `seed ${seed}`).toEqual(
        bruteWindowMax(input.values, input.k),
      );
    }
  });

  it('produces one answer per window', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateWindowInput(seed);
      const work = panel(slidingWindowMax.run(input), 'work');
      expect(work.windows, `seed ${seed}`).toBe(input.values.length - input.k + 1);
    }
  });

  /** Every index leaves the deque exactly once, either as too small or by sliding out. */
  it('accounts for every index that entered the deque', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateWindowInput(seed);
      const work = panel(slidingWindowMax.run(input), 'work');
      const left = Number(work['dropped as smaller']) + Number(work['slid out']);
      expect(left + Number(work['deque at end']), `seed ${seed}`).toBe(input.values.length);
    }
  });

  it('handles a window of one and a window covering everything', () => {
    expect(list(slidingWindowMax.run({ values: [3, 1, 4, 1], k: 1 }), 'maxima')).toEqual([
      3, 1, 4, 1,
    ]);
    expect(list(slidingWindowMax.run({ values: [3, 1, 4, 1], k: 4 }), 'maxima')).toEqual([4]);
  });

  /**
   * Popping on `<=` rather than `<` does not change a single answer — with `<` the older equal
   * value simply waits and expires later — so asserting the maxima proves nothing about it. What
   * it does change is how much is kept: on values with a repeat, `<=` drops the older copy at
   * once and `<` carries it until it slides out. That is the difference worth pinning.
   */
  it('drops an equal value at once rather than carrying it to its expiry', () => {
    const work = panel(slidingWindowMax.run({ values: [1, 3, 3, 2], k: 2 }), 'work');
    expect(list(slidingWindowMax.run({ values: [1, 3, 3, 2], k: 2 }), 'maxima')).toEqual([3, 3, 3]);
    expect(work['dropped as smaller']).toBe(2);
    expect(work['slid out']).toBe(0);
  });
});

describe('all three pages', () => {
  it.each([
    ['Next greater', nextGreaterElement],
    ['Largest rectangle', largestRectangle],
    ['Sliding window max', slidingWindowMax],
  ])('%s is deterministic', (_name, meta) => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
  });
});

describe('what the closing frame marks', () => {
  const marks = (trace: Trace<'array'>, style: string): number[] =>
    (last(trace).highlights ?? [])
      .filter((h) => h.style === style)
      .flatMap((h) => h.indices)
      .sort((a, b) => a - b);

  /**
   * The `found` style is set on each value as it is settled, so without clearing it the last one
   * settled is left lit while others just as settled sit plain — a distinction the frame is not
   * making. Every settled value is marked, and every unsettled one carries the error style.
   */
  it('marks every settled value, not just the last one settled', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateHeights(seed);
      const trace = nextGreaterElement.run(input);
      const answers = list(trace, 'answers');
      const settled = answers.flatMap((v, i) => (v === '—' ? [] : [i]));
      const never = answers.flatMap((v, i) => (v === '—' ? [i] : []));
      expect(marks(trace, 'found'), `seed ${seed}`).toEqual(settled);
      expect(marks(trace, 'error'), `seed ${seed}`).toEqual(never);
    }
  });
});
