import { describe, expect, it } from 'vitest';
import { ahoCorasick } from '@/algorithms/strings/ahoCorasick';
import { kasaiLcp } from '@/algorithms/strings/kasaiLcp';
import { manacher } from '@/algorithms/strings/manacher';
import { runLengthEncoding } from '@/algorithms/strings/runLength';
import { suffixArray } from '@/algorithms/strings/suffixArray';
import { suffixAutomaton } from '@/algorithms/strings/suffixAutomaton';
import { huffmanTree } from '@/algorithms/trees/huffman';

/**
 * One character, two units.
 *
 * Every string page in the catalogue draws one cell per code point and counts symbols the same
 * way — `Array.from(text)`, `for (const ch of text)`. `String#length` counts UTF-16 units, and
 * an astral character is two of them. Six pages mixed the two: one threw outright (a match
 * ending in cell 0 pushed index -1 and the array reducer refused it), one reported a match one
 * cell to the left per surrogate pair before it, and four published a number the same panel or
 * the same sentence contradicted — "1 character becomes 3 characters" beside an encoding with
 * two characters in it.
 *
 * The pins are laws rather than recorded values wherever there is one to state: the published
 * length equals the characters of the thing it measures, a fixed-length code is never beaten by
 * a prefix code that Huffman built, and two pages that sort the same suffixes agree.
 */

const EMOJI = '\u{1F600}'; // U+1F600, one code point, two UTF-16 units
const TRAM = '\u{1F683}';
const REPLACEMENT = '�'; // above D800-DBFF as a code point, below it as a code unit

const chars = (value: string): string[] => Array.from(value);

const panel = (
  trace: { snapshots: readonly { auxiliary: Record<string, { state: unknown } | undefined> }[] },
  name: string,
): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

describe('Aho-Corasick: a pattern measured the way the text is', () => {
  const matchesOf = (text: string, patterns: string): string =>
    String(panel(ahoCorasick.run({ text, patterns }), 'search').matches);

  it('reports an astral match at the cell it is drawn in', () => {
    expect(matchesOf(EMOJI, EMOJI)).toBe(`${EMOJI}@0`);
    expect(matchesOf(`a${EMOJI}`, EMOJI)).toBe(`${EMOJI}@1`);
    expect(matchesOf(`${EMOJI}b${EMOJI}`, `${EMOJI}, b`)).toBe(`${EMOJI}@0 b@1 ${EMOJI}@2`);
  });

  it('never highlights a cell outside the text', () => {
    for (const [text, patterns] of [
      [EMOJI, EMOJI],
      [`a${EMOJI}b`, `${EMOJI}, ab, b`],
      [`${EMOJI}${TRAM}`, `${EMOJI}${TRAM}`],
      ['abcab', 'ab, bc'],
    ] as const) {
      // `assertIndex` in the array reducer refuses an index outside the array, so a highlight
      // at -1 throws out of `run` — getting a trace back at all is the assertion. The event
      // count keeps the sweep honest about having walked the text.
      const trace = ahoCorasick.run({ text, patterns });
      expect(trace.events.length, `${text} / ${patterns}`).toBeGreaterThan(chars(text).length);
    }
  });

  it('still reports plain text the same way', () => {
    expect(matchesOf('abcab', 'ab, bc')).toBe('ab@0 bc@1 ab@3');
  });
});

describe('Huffman: the two sides of the saving count the same text', () => {
  const cost = (text: string): Record<string, unknown> => panel(huffmanTree.run({ text }), 'cost');

  it('charges a fixed-length code for the symbols there are', () => {
    // Two astral characters: a two-symbol alphabet spends one bit each either way, so there is
    // no saving to be had. Measured in UTF-16 units the fixed code was charged for four.
    expect(cost(`\u{1F44D}\u{1F44E}`)).toEqual({
      symbols: 2,
      'fixed-length bits': 2,
      'Huffman bits': 2,
      saved: '0%',
    });
  });

  it('answers an empty text instead of throwing', () => {
    const trace = huffmanTree.run({ text: '' });
    expect(messages(trace).at(-1)).toMatch(/no characters/);
    expect(panel(trace, 'cost')).toEqual({
      symbols: 0,
      'fixed-length bits': 0,
      'Huffman bits': 0,
      saved: '0%',
    });
  });

  it('never claims a prefix code beat a fixed-length one', () => {
    // Huffman is optimal among prefix codes and a fixed-length code is one, so the Huffman cost
    // can never exceed it — and a saving over a text of a different length is not a saving.
    let checked = 0;
    const texts = [`${EMOJI}${TRAM}`, `${EMOJI}${EMOJI}${TRAM}`, 'abracadabra', 'aab'];
    for (let seed = 1; seed <= 12; seed++) texts.push(huffmanTree.generateInput(seed).text);
    for (const text of texts) {
      const c = cost(text);
      const fixed = Number(c['fixed-length bits']);
      const coded = Number(c['Huffman bits']);
      const symbols = Number(c.symbols);
      expect(coded, text).toBeLessThanOrEqual(fixed);
      expect(fixed, text).toBe(chars(text).length * Math.max(1, Math.ceil(Math.log2(symbols))));
      checked++;
    }
    expect(checked).toBeGreaterThan(14);
  });
});

describe('Run-length encoding: the saving is in characters', () => {
  const encoding = (text: string): Record<string, unknown> =>
    panel(runLengthEncoding.run({ text }), 'encoding');

  it('counts the encoding it prints', () => {
    expect(encoding(EMOJI)).toEqual({
      text: EMOJI,
      encoded: `1${EMOJI}`,
      runs: 1,
      'characters saved': -1,
    });
  });

  it('keeps the subtraction in one unit, on every text', () => {
    const texts = [EMOJI, `${EMOJI}${EMOJI}${TRAM}`, 'aaabbbccccd', 'abc', 'a'];
    for (let seed = 1; seed <= 10; seed++) texts.push(runLengthEncoding.generateInput(seed).text);
    for (const text of texts) {
      const e = encoding(text);
      const encoded = String(e.encoded);
      expect(Number(e['characters saved']), text).toBe(chars(text).length - chars(encoded).length);
      const closing = messages(runLengthEncoding.run({ text })).at(-1) ?? '';
      const said = /becomes (\d+) character/.exec(closing);
      expect(Number(said?.[1]), `${text}: ${closing}`).toBe(chars(encoded).length);
    }
  });
});

describe("Manacher: the answer's length is the answer's length", () => {
  it('states a length the rest of the panel agrees with', () => {
    for (const text of [EMOJI, `${EMOJI}${TRAM}${EMOJI}`, 'racecar', 'abba', 'a']) {
      const result = panel(manacher.run({ text }), 'result');
      const answer = String(result['longest palindrome']);
      expect(Number(result['its length']), text).toBe(chars(answer).length);
      // The reach the closing sentence prints is `p[best]` on the transformed string, which is
      // the length of the palindrome in the original text — the page slices the answer out with
      // it. So the two numbers printed in the same breath have to be equal, and were not.
      const reach = /The largest reach is (\d+)/.exec(
        messages(manacher.run({ text })).at(-1) ?? '',
      );
      expect(Number(reach?.[1]), `${text} reach against length`).toBe(chars(answer).length);
    }
  });
});

describe('Suffix array and Kasai: one order, not two', () => {
  const order = (text: string): string =>
    String(panel(suffixArray.run({ text }), 'order')['sorted order']);

  const rows = (text: string): string => {
    const trace = kasaiLcp.run({ text });
    const final = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    return (final.rowLabels ?? []).join(', ');
  };

  it('sorts the same suffixes the same way on both pages', () => {
    for (const text of [
      `${EMOJI}${REPLACEMENT}`,
      `${EMOJI}${REPLACEMENT}${EMOJI}`,
      'banana',
      'mississippi',
    ]) {
      expect(rows(text), text).toBe(order(text));
    }
  });

  it('ranks the first round by code point, as the displayed listing says', () => {
    // U+FFFD is above the surrogate range as a code point and below it as a code unit, so the
    // two collations disagree on exactly this pair — and `Array#sort` was giving the code-unit
    // one while the page's own source says `codePointAt`.
    expect(order(`${EMOJI}${REPLACEMENT}`)).toBe('1, 0');
  });
});

describe('Suffix automaton: the query rows are published', () => {
  it('shows the query and the verdict whatever the text', () => {
    for (const [text, query] of [
      ['aaaa', ''],
      ['aab', ''],
      ['aaaa', 'aa'],
      ['aab', 'ba'],
    ] as const) {
      const shown = panel(suffixAutomaton.run({ text, query }), 'automaton');
      expect(shown.query, `${text} / "${query}"`).toBe(query === '' ? '(empty)' : query);
      expect(shown.verdict, `${text} / "${query}"`).toBe(
        text.includes(query) ? 'accepted' : 'rejected',
      );
    }
  });
});
