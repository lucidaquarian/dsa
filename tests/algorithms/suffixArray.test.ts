import { describe, expect, it } from 'vitest';
import { kasaiLcp, naiveLcp } from '@/algorithms/strings/kasaiLcp';
import { kasaiLcpArray } from '@/algorithms/strings/kasaiShared';
import { longestRepeatedSubstring } from '@/algorithms/strings/longestRepeated';
import { isPalindromeByReversal, palindromeCheck } from '@/algorithms/strings/palindromeCheck';
import { buildSuffixArray, naiveSuffixArray, suffixArray } from '@/algorithms/strings/suffixArray';
import {
  generatePalindromeCheckInput,
  generateSuffixInput,
  longestRepeated,
} from '@/algorithms/strings/textInput';
import type { GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const lastAux = (trace: Trace, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return result(snapshot.auxiliary[name]?.state);
};

const lastGrid = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const numbers = (value: unknown): number[] =>
  String(value)
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((n) => !Number.isNaN(n));

describe('Suffix array (prefix doubling)', () => {
  it('sorts the suffixes, checked against sorting them as plain strings', () => {
    for (const seed of SEEDS) {
      const { text } = generateSuffixInput(seed);
      const reported = numbers(lastAux(suffixArray.run({ text }), 'order')['sorted order']);
      expect(reported, `seed ${String(seed)}: ${text}`).toEqual(naiveSuffixArray(text).order);
      // And the shared builder the other pages import must agree with the page that draws it.
      expect(buildSuffixArray(Array.from(text))).toEqual(reported);
    }
  });

  it('agrees on texts chosen to make the rounds matter', () => {
    for (const text of ['banana', 'mississippi', 'aaaaaa', 'abcdef', 'ab', 'a', 'abababab']) {
      const reported = numbers(lastAux(suffixArray.run({ text }), 'order')['sorted order']);
      expect(reported, text).toEqual(naiveSuffixArray(text).order);
    }
  });

  it('takes a round per doubling and reads each character exactly once', () => {
    // Sorting the suffixes with a string comparator gives exactly the same array, so the order
    // proves nothing about the method. What separates them is that only the first round touches
    // the text at all; every later round compares two small numbers. The doubling makes *more*
    // comparisons than a string sort at this size — the page says so — so the claim to pin is the
    // reading, not the comparing.
    for (const seed of SEEDS) {
      const { text } = generateSuffixInput(seed);
      const stats = lastAux(suffixArray.run({ text }), 'order');
      let expected = 1;
      for (let k = 1; k < text.length; k *= 2) expected++;
      expect(Number(stats.rounds), `seed ${String(seed)}: ${text}`).toBe(expected);
      expect(Number(stats['characters read'])).toBe(text.length);
      expect(Number(stats['characters a string sort would compare'])).toBe(
        naiveSuffixArray(text).comparisons,
      );
      expect(Number(stats['rank comparisons'])).toBeGreaterThan(0);
    }
  });

  it('is honest about which side is cheaper on the text it is given', () => {
    // A text of one repeated character is the string sort's worst case: every comparison reads to
    // the end. Twelve characters of it should cost the string sort more than the doubling, and
    // the page's two numbers have to reflect that rather than assert a general win.
    const stats = lastAux(suffixArray.run({ text: 'aaaaaaaaaaaa' }), 'order');
    expect(Number(stats['characters a string sort would compare'])).toBeGreaterThan(
      Number(stats['characters read']),
    );
    // And on ordinary text the string sort really is cheaper, which is why the page does not
    // claim otherwise.
    const ordinary = lastAux(suffixArray.run({ text: 'abcdefghijkl' }), 'order');
    expect(Number(ordinary['rank comparisons'])).toBeGreaterThan(
      Number(ordinary['characters a string sort would compare']),
    );
  });

  it('draws a rank column per round, ending with every rank distinct', () => {
    for (const text of ['banana', 'mississippi', 'abcabcabx']) {
      const snapshot = lastGrid(suffixArray.run({ text }));
      const lastColumn = snapshot.cells.map((row) => Number(row[row.length - 1] ?? -1));
      expect(new Set(lastColumn).size, text).toBe(text.length);
      // The final ranks are the inverse of the sorted order.
      const order = naiveSuffixArray(text).order;
      order.forEach((start, rank) => {
        expect(lastColumn[start], `${text} at ${String(start)}`).toBe(rank);
      });
    }
  });

  it('counts the suffixes that still tie, not the splits the later rounds still owe', () => {
    // The round-k sentence names suffixes that tie, and n minus the number of distinct ranks is a
    // different number: the splits still owed. The two part company as soon as one tie group holds
    // more than two suffixes, or there is more than one group — "banana" after round 2 has two
    // pairs tying, four suffixes against a surplus of two. So the count is rebuilt here from the
    // text, by ranking the k-character prefixes directly rather than reading the page's own tally.
    const tiedAfter = (text: string, k: number): number => {
      // A suffix shorter than k pads with NUL so it ranks below any longer suffix extending it,
      // which is what the page's -1 second component does.
      const keys = Array.from({ length: text.length }, (_, i) =>
        text.slice(i, i + k).padEnd(k, '\u0000'),
      );
      const distinct = [...new Set(keys)].sort();
      const sizes = new Map<number, number>();
      for (const key of keys) {
        const rank = distinct.indexOf(key);
        sizes.set(rank, (sizes.get(rank) ?? 0) + 1);
      }
      return [...sizes.values()].filter((size) => size > 1).reduce((sum, size) => sum + size, 0);
    };
    // Hand-checked, so the reference cannot quietly become the thing it is checking: the
    // 2-character prefixes of "banana" are ba, an, na, an, na, a — two pairs tie, so four
    // suffixes tie where n minus the four distinct ranks is two.
    expect(tiedAfter('banana', 2)).toBe(4);

    const narration = (text: string): string[] =>
      suffixArray
        .run({ text })
        .events.flatMap((e) => (typeof e.message === 'string' ? [e.message] : []));

    // Seeds 1, 4 and 9 each reach a round that still has ties, seed 9 two of them; "banana" is the
    // only text here with two separate tie groups, and "aabb" has distinct ranks from round 2 on,
    // which covers the settled branch.
    const texts = [...[1, 4, 9].map((seed) => generateSuffixInput(seed).text), 'banana', 'aabb'];
    for (const text of texts) {
      const seen: number[] = [];
      let tieSentences = 0;
      for (const message of narration(text)) {
        const header = /^Round (\d+) sorts by the first/.exec(message);
        if (header === null) continue;
        const roundNumber = Number(header[1]);
        seen.push(roundNumber);
        const label = `${text} round ${roundNumber}`;
        // Round r has just sorted by the first 2^(r-1) characters.
        const tied = tiedAfter(text, 2 ** (roundNumber - 1));
        const said = /(\d+) suffix(?:es)? still tie\./.exec(message);
        if (tied === 0) {
          expect(message, label).toContain('Every rank is now distinct, so the order is settled.');
          expect(said, label).toBeNull();
          continue;
        }
        expect(said, label).not.toBeNull();
        expect(Number(said?.[1]), label).toBe(tied);
        // A tie takes two suffixes, so the sentence can never name one: "1 suffix still tie." is
        // exactly how counting the owed splits instead of the suffixes reads out.
        expect(said?.[1], label).not.toBe('1');
        tieSentences++;
      }
      // Every doubling round after the first narrates this sentence, so each one was checked above
      // and a header regex that matched nothing could not pass.
      let roundCount = 1;
      for (let k = 1; k < text.length; k *= 2) roundCount++;
      expect(seen, text).toEqual(Array.from({ length: roundCount - 1 }, (_, i) => i + 2));
      // And the inputs really do reach the branch they were picked for.
      if (text === 'aabb') expect(tieSentences, text).toBe(0);
      else expect(tieSentences, text).toBeGreaterThan(0);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateSuffixInput(seed);
      const a = suffixArray.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(suffixArray.run(input).events));
      expectValidLineReferences(suffixArray, a);
    }
    for (const text of ['', 'a', 'aa', 'abcdefghijkl'])
      expectValidLineReferences(suffixArray, suffixArray.run({ text }));
  });
});

describe("Longest common prefix array (Kasai's algorithm)", () => {
  /** Every neighbouring pair compared from scratch, with no carried overlap. */
  const reference = (text: string): number[] => {
    const sa = naiveSuffixArray(text).order;
    return sa.map((a, r) => {
      if (r + 1 >= sa.length) return 0;
      const b = sa[r + 1] ?? 0;
      let length = 0;
      while (
        a + length < text.length &&
        b + length < text.length &&
        text[a + length] === text[b + length]
      )
        length++;
      return length;
    });
  };

  it('measures every neighbouring pair, checked pair by pair', () => {
    for (const seed of SEEDS) {
      const { text } = generateSuffixInput(seed);
      const expected = reference(text);
      const reported = numbers(lastAux(kasaiLcp.run({ text }), 'lcp')['lcp array']);
      expect(reported, `seed ${String(seed)}: ${text}`).toEqual(expected.slice(0, -1));
      // The array the other pages import has to be the same one this page draws.
      expect(kasaiLcpArray(Array.from(text), naiveSuffixArray(text).order).lcp).toEqual(expected);
    }
  });

  it('draws the same numbers it reports, and marks the last row as having no pair', () => {
    for (const text of ['banana', 'mississippi', 'abracadabra']) {
      const snapshot = lastGrid(kasaiLcp.run({ text }));
      const drawn = snapshot.cells.map((row) => row[1]);
      expect(drawn.slice(0, -1).map(Number), text).toEqual(reference(text).slice(0, -1));
      // The last suffix in sorted order has no neighbour below it, so its cell holds no number.
      expect(drawn[drawn.length - 1], text).toBe('-');
    }
  });

  it('carries the overlap forward instead of starting each pair from scratch', () => {
    // The LCP array is easy to get quadratically, and the quadratic version produces exactly the
    // same numbers. The carried value is the whole idea, so the comparison count is what to pin:
    // it falls by one per step and rises only on a success, which bounds it at about 2n.
    for (const seed of SEEDS) {
      const { text } = generateSuffixInput(seed);
      const stats = lastAux(kasaiLcp.run({ text }), 'lcp');
      const sa = naiveSuffixArray(text).order;
      expect(Number(stats['measuring each pair separately'])).toBe(
        naiveLcp(Array.from(text), sa).comparisons,
      );
      expect(
        Number(stats['character comparisons']),
        `seed ${String(seed)}: ${text}`,
      ).toBeLessThanOrEqual(3 * text.length);
      // The page narrates the shared walk rather than running its own, so the same bound has to
      // hold for the helper the other pages import.
      expect(kasaiLcpArray(Array.from(text), sa).comparisons).toBe(
        Number(stats['character comparisons']),
      );
    }

    // A text of one repeated character is where the quadratic version is worst and the carried
    // overlap saves most; random text hides the difference.
    const stats = lastAux(kasaiLcp.run({ text: 'aaaaaaaaaaaa' }), 'lcp');
    expect(Number(stats['character comparisons'])).toBeLessThan(
      Number(stats['measuring each pair separately']),
    );
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateSuffixInput(seed);
      const a = kasaiLcp.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(kasaiLcp.run(input).events));
      expectValidLineReferences(kasaiLcp, a);
    }
    for (const text of ['', 'a', 'aa', 'abcdefghijkl'])
      expectValidLineReferences(kasaiLcp, kasaiLcp.run({ text }));
  });
});

describe('Longest repeated substring', () => {
  it('finds a repeat as long as the best an exhaustive search finds', () => {
    for (const seed of SEEDS) {
      const { text } = generateSuffixInput(seed);
      const stats = lastAux(longestRepeatedSubstring.run({ text }), 'repeat');
      const answer = String(stats['longest repeated substring']);
      const expected = longestRepeated(text);
      expect(answer === 'none' ? 0 : answer.length, `seed ${String(seed)}: ${text}`).toBe(
        expected.length,
      );
      if (answer !== 'none') {
        // It must really occur twice, not merely be the right length.
        expect(text.indexOf(answer)).toBeGreaterThanOrEqual(0);
        expect(text.indexOf(answer, text.indexOf(answer) + 1)).toBeGreaterThanOrEqual(0);
        expect(numbers(stats['occurs at'])).toHaveLength(2);
        for (const at of numbers(stats['occurs at']))
          expect(text.slice(at, at + answer.length)).toBe(answer);
      }
    }
  });

  it('agrees on texts with no repeat and with a repeat that overlaps itself', () => {
    expect(
      String(
        lastAux(longestRepeatedSubstring.run({ text: 'abcdef' }), 'repeat')[
          'longest repeated substring'
        ],
      ),
    ).toBe('none');
    // "aaaa" repeats "aaa" at 0 and 1 — the two occurrences overlap, which a naive scan that
    // insisted on disjoint copies would miss.
    expect(
      String(
        lastAux(longestRepeatedSubstring.run({ text: 'aaaa' }), 'repeat')[
          'longest repeated substring'
        ],
      ),
    ).toBe('aaa');
    expect(
      String(
        lastAux(longestRepeatedSubstring.run({ text: 'banana' }), 'repeat')[
          'longest repeated substring'
        ],
      ),
    ).toBe('ana');
  });

  it('leaves no blank cell in the overlap column', () => {
    const trace = longestRepeatedSubstring.run({ text: 'abracadabra' });
    const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const panel = snapshot.panels.find((one) => one.name === 'suffixes');
    const column = panel?.kind === 'grid' ? panel.state.cells.map((row) => row[1]) : [];
    expect(column).toHaveLength(11);
    expect(column.every((cell) => cell !== null)).toBe(true);
    expect(column[column.length - 1]).toBe('-');
  });

  it('marks both occurrences in the text, not just one', () => {
    const trace = longestRepeatedSubstring.run({ text: 'abracadabra' });
    const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const panel = snapshot.panels.find((one) => one.name === 'text');
    const marked = new Set(
      (panel?.kind === 'array' ? panel.state.highlights : [])
        .filter((h) => h.style === 'found')
        .flatMap((h) => h.indices),
    );
    // "abra" at 0 and at 7.
    expect([...marked].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 7, 8, 9, 10]);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateSuffixInput(seed);
      const a = longestRepeatedSubstring.run(input);
      expect(JSON.stringify(a.events)).toBe(
        JSON.stringify(longestRepeatedSubstring.run(input).events),
      );
      expectValidLineReferences(longestRepeatedSubstring, a);
    }
    for (const text of ['', 'a', 'aa', 'abcdef'])
      expectValidLineReferences(longestRepeatedSubstring, longestRepeatedSubstring.run({ text }));
  });
});

describe('Palindrome check', () => {
  it('agrees with stripping the text and comparing it with its reverse', () => {
    for (const seed of SEEDS) {
      const input = generatePalindromeCheckInput(seed);
      const verdict = String(lastAux(palindromeCheck.run(input), 'check').palindrome);
      expect(verdict === 'yes', `seed ${String(seed)}: ${input.text}`).toBe(
        isPalindromeByReversal(input.text),
      );
    }
  });

  it('ignores case and punctuation, and says so in what it kept', () => {
    for (const text of [
      'Was it a car or a cat I saw',
      'No lemon, no melon',
      'Not a palindrome',
      'AbBa',
      'ab',
      'a',
      '.,!',
      '12 34 43 21',
    ]) {
      const stats = lastAux(palindromeCheck.run({ text }), 'check');
      expect(String(stats.palindrome) === 'yes', text).toBe(isPalindromeByReversal(text));
      expect(String(stats['letters and digits only']), text).toBe(
        Array.from(text)
          .filter((c) => /[a-z0-9]/i.test(c))
          .map((c) => c.toLowerCase())
          .join(''),
      );
    }
  });

  it('leaves every matched pair and every skipped character marked', () => {
    // Highlights replace per style, so both sets have to be re-sent as they grow. Marking only
    // the newest skip left one greyed-out character on a text where four were skipped.
    const text = "Madam, I'm Adam";
    const trace = palindromeCheck.run({ text });
    const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const style = (name: string) =>
      new Set(snapshot.highlights.filter((h) => h.style === name).flatMap((h) => h.indices));
    const alnum = Array.from(text).map((c) => /[a-z0-9]/i.test(c));
    // Everything that does not count is greyed out, whichever pointer walked past it.
    expect([...style('muted')].sort((a, b) => a - b)).toEqual(
      alnum.flatMap((keep, i) => (keep ? [] : [i])),
    );
    // Every letter is matched except the middle one, where the two pointers met.
    expect([...style('found')].sort((a, b) => a - b)).toEqual(
      alnum.flatMap((keep, i) => (keep && i !== 7 ? [i] : [])),
    );
  });

  it('does not call a skipped character the middle of the palindrome', () => {
    // "12 34 43 21" folds to eight digits, so there is no middle character at all — the pointers
    // happen to meet on a space, which is not its own mirror and should not be described as one.
    const messages = (text: string) =>
      palindromeCheck
        .run({ text })
        .events.flatMap((ev) => (ev.message === undefined ? [] : [ev.message]))
        .join(' ');
    expect(messages('12 34 43 21')).not.toContain('its own mirror');
    expect(messages('12 34 5 43 21')).toContain('its own mirror');
  });

  it('stops at the first mismatch instead of walking the whole text', () => {
    // Two pointers can settle a long text in one comparison, which reversing cannot.
    const early = lastAux(palindromeCheck.run({ text: 'zaaaaaaaaaaaaaaaaaaaaaaaaa' }), 'check');
    expect(String(early.palindrome)).toBe('no');
    expect(Number(early['character comparisons'])).toBe(1);
  });

  it('generates both answers, always with something to skip or fold', () => {
    const verdicts = new Set<string>();
    for (const seed of SEEDS) {
      const { text } = generatePalindromeCheckInput(seed);
      verdicts.add(isPalindromeByReversal(text) ? 'yes' : 'no');
      const kept = Array.from(text).filter((c) => /[a-z0-9]/i.test(c));
      expect(kept.length, `seed ${String(seed)}: ${text}`).toBeLessThan(text.length);
    }
    expect(verdicts.size).toBe(2);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generatePalindromeCheckInput(seed);
      const a = palindromeCheck.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(palindromeCheck.run(input).events));
      expectValidLineReferences(palindromeCheck, a);
    }
    for (const text of ['', 'a', 'ab', '...', 'aA'])
      expectValidLineReferences(palindromeCheck, palindromeCheck.run({ text }));
  });
});
