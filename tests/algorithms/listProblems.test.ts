import { describe, expect, it } from 'vitest';
import {
  generateDupInput,
  generateJoinInput,
  generatePalindromeInput,
} from '@/algorithms/linkedList/input';
import { listIntersection } from '@/algorithms/linkedList/intersection';
import { listPalindrome } from '@/algorithms/linkedList/palindrome';
import { listRemoveDuplicates } from '@/algorithms/linkedList/removeDuplicates';
import type { AlgorithmMeta } from '@/engine/registry';
import type { LinkedSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'linked'>): LinkedSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'linked'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** The values still reachable from head, which is what the page has actually left behind. */
const chainValues = (trace: Trace<'linked'>): number[] => {
  const s = last(trace);
  const out: number[] = [];
  const seen = new Set<string>();
  let id = s.pointers.head ?? null;
  while (id !== null && !seen.has(id) && s.nodes[id]) {
    seen.add(id);
    out.push(Number(s.nodes[id]?.value ?? 0));
    id = s.next[id] ?? null;
  }
  return out;
};

describe('Remove duplicates from a sorted list', () => {
  it('leaves exactly the distinct values, in order, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateDupInput(seed);
      expect(chainValues(listRemoveDuplicates.run(input)), `seed ${seed}`).toEqual([
        ...new Set(input.values),
      ]);
    }
  });

  /**
   * Three or more of the same value in a row is the case that separates staying put after an
   * unlink from stepping forward. Stepping forward leaves every second copy behind, and a
   * list with only pairs of duplicates would never show it.
   */
  it('collapses a long run of equal values to one', () => {
    expect(chainValues(listRemoveDuplicates.run({ values: [4, 4, 4, 4, 4] }))).toEqual([4]);
    expect(chainValues(listRemoveDuplicates.run({ values: [1, 2, 2, 2, 3] }))).toEqual([1, 2, 3]);
  });

  it('leaves a list with no duplicates alone, and copes with one node', () => {
    expect(chainValues(listRemoveDuplicates.run({ values: [1, 2, 3] }))).toEqual([1, 2, 3]);
    expect(panel(listRemoveDuplicates.run({ values: [1, 2, 3] }), 'pass').removed).toBe(0);
    expect(chainValues(listRemoveDuplicates.run({ values: [7] }))).toEqual([7]);
  });

  it('makes one comparison per neighbouring pair it ever sees', () => {
    const values = [1, 1, 2, 3, 3, 3];
    const state = panel(listRemoveDuplicates.run({ values }), 'pass');
    expect(state.removed).toBe(3);
    expect(state['values left']).toBe(3);
    expect(Number(state.comparisons)).toBe(values.length - 1);
  });
});

describe('Is the list a palindrome?', () => {
  const isPalindrome = (values: number[]): boolean =>
    values.every((v, i) => v === values[values.length - 1 - i]);

  it('agrees with comparing the values against their reverse, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = generatePalindromeInput(seed);
      expect(panel(listPalindrome.run(input), 'check').palindrome, `seed ${seed}`).toBe(
        isPalindrome(input.values),
      );
    }
  });

  /** A demo of nothing again if every seed answered the same way. */
  it('produces both answers across its own seeds', () => {
    const answers = new Set<unknown>();
    for (let seed = 1; seed <= 16; seed++)
      answers.add(panel(listPalindrome.run(generatePalindromeInput(seed)), 'check').palindrome);
    expect(answers).toEqual(new Set([true, false]));
  });

  it('handles odd and even lengths, and the shortest lists', () => {
    expect(panel(listPalindrome.run({ values: [1, 2, 1] }), 'check').palindrome).toBe(true);
    expect(panel(listPalindrome.run({ values: [1, 2, 2, 1] }), 'check').palindrome).toBe(true);
    expect(panel(listPalindrome.run({ values: [1, 2, 3, 1] }), 'check').palindrome).toBe(false);
    expect(panel(listPalindrome.run({ values: [5] }), 'check').palindrome).toBe(true);
    expect(panel(listPalindrome.run({ values: [5, 5] }), 'check').palindrome).toBe(true);
    expect(panel(listPalindrome.run({ values: [5, 6] }), 'check').palindrome).toBe(false);
  });

  /** It stops at the first mismatch rather than walking the rest. */
  it('stops as soon as a pair disagrees', () => {
    const early = panel(listPalindrome.run({ values: [9, 2, 3, 4, 1] }), 'check');
    expect(early.palindrome).toBe(false);
    expect(Number(early.comparisons)).toBe(1);
  });
});

describe('Where two lists join', () => {
  it('finds the join exactly when there is a shared tail, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = generateJoinInput(seed);
      const state = panel(listIntersection.run(input), 'walk');
      if (input.shared.length === 0) expect(state.join, `seed ${seed}`).toBe('none');
      else expect(state.join, `seed ${seed}`).toBe(input.shared[0]);
    }
  });

  /**
   * The lists must be different lengths for the switching to matter — with equal lengths a
   * naive side-by-side walk would also work, so that case proves nothing on its own.
   */
  it('works when the two lists are very different lengths', () => {
    const state = panel(
      listIntersection.run({ a: [1, 2, 3, 4, 5, 6], b: [9], shared: [7, 8] }),
      'walk',
    );
    expect(state.join).toBe(7);
    expect(Number(state.switches)).toBeGreaterThan(0);
  });

  it('reports no join when the lists are separate, and handles an empty prefix', () => {
    expect(panel(listIntersection.run({ a: [1, 2], b: [3, 4], shared: [] }), 'walk').join).toBe(
      'none',
    );
    expect(panel(listIntersection.run({ a: [], b: [3], shared: [8, 9] }), 'walk').join).toBe(8);
  });
});

describe('the last frame', () => {
  it.each([
    ['Remove duplicates', listRemoveDuplicates],
    ['Palindrome', listPalindrome],
    ['Intersection', listIntersection],
  ])('%s keeps no working highlight past the step that owns it', (_name, meta: AlgorithmMeta) => {
    for (let seed = 1; seed <= 8; seed++) {
      const left = (last(meta.run(meta.generateInput(seed)) as Trace<'linked'>).highlights ?? [])
        .filter((h) => h.ids.length > 0)
        .map((h) => h.style);
      expect(left, `seed ${seed}`).not.toContain('compare');
    }
  });

  /**
   * The palindrome page is the exception to the rule above: it ends a failed check with the
   * offending pair still marked, because that pair is the answer rather than working state. So
   * the mark has to be there when the list is not a palindrome, and nowhere when it is — a page
   * that marked a pair on a palindrome would be reporting a mismatch that never happened.
   */
  it('Palindrome marks the disagreeing pair, and only when there is one', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = listPalindrome.generateInput(seed);
      const trace = listPalindrome.run(input);
      const marked = (last(trace).highlights ?? []).filter((h) => h.style === 'error');
      const isPalindrome = panel(trace, 'check').palindrome === true;
      if (isPalindrome) expect(marked, `seed ${seed}`).toHaveLength(0);
      else
        expect(
          marked.flatMap((h) => h.ids),
          `seed ${seed}`,
        ).toHaveLength(2);
    }
  });

  it.each([
    ['Remove duplicates', listRemoveDuplicates],
    ['Palindrome', listPalindrome],
    ['Intersection', listIntersection],
  ])('%s is deterministic', (_name, meta: AlgorithmMeta) => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
  });
});
