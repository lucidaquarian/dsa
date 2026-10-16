import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { generateSuffixInput, MAX_SUFFIX_TEXT, suffixSchema, type TextInput } from './textInput';

const source = `function suffixArray(s: string): number[] {
  let rank = [...s].map((c) => c.codePointAt(0));    // rank by the first character alone
  const sa = [...s].map((_, i) => i);
  for (let k = 1; k < s.length; k *= 2) {
    const key = (i) => [rank[i], i + k < s.length ? rank[i + k] : -1];
    sa.sort((a, b) => cmp(key(a), key(b)));          // two small numbers, not two strings
    const next = [];
    for (let r = 0, i = 0; i < sa.length; i++) {
      if (i > 0 && cmp(key(sa[i - 1]), key(sa[i])) !== 0) r++;
      next[sa[i]] = r;
    }
    rank = next;
  }
  return sa;
}
`;

const cmp = (a: readonly [number, number], b: readonly [number, number]): number =>
  a[0] - b[0] || a[1] - b[1];

/** The suffix array built the slow, obvious way, plus the character comparisons it costs. */
export function naiveSuffixArray(text: string): { order: number[]; comparisons: number } {
  let comparisons = 0;
  const order = Array.from({ length: text.length }, (_, i) => i).sort((a, b) => {
    let i = 0;
    while (a + i < text.length && b + i < text.length) {
      comparisons++;
      if (text[a + i] !== text[b + i]) return (text[a + i] ?? '') < (text[b + i] ?? '') ? -1 : 1;
      i++;
    }
    comparisons++;
    return text.length - a - (text.length - b);
  });
  return { order, comparisons };
}

/** Prefix doubling, shared with the pages that need a suffix array without drawing one. */
export function buildSuffixArray(text: readonly string[]): number[] {
  const n = text.length;
  let rank = text.map((c) => c.codePointAt(0) ?? 0);
  const sa = Array.from({ length: n }, (_, i) => i);
  const key = (i: number, k: number): [number, number] => [
    rank[i] ?? 0,
    i + k < n ? (rank[i + k] ?? 0) : -1,
  ];
  for (let k = 1; k < n; k *= 2) {
    sa.sort((a, b) => cmp(key(a, k), key(b, k)));
    const next = Array.from({ length: n }, () => 0);
    let r = 0;
    for (let i = 0; i < n; i++) {
      const here = sa[i] ?? 0;
      if (i > 0 && cmp(key(sa[i - 1] ?? 0, k), key(here, k)) !== 0) r++;
      next[here] = r;
    }
    rank = next;
  }
  return sa;
}

const suffixLabel = (text: readonly string[], start: number): string => {
  const rest = text.slice(start).join('');
  return rest.length > 6 ? `${rest.slice(0, 5)}.` : rest;
};

export const suffixArray = defineAlgorithm({
  id: 'suffix-array',
  name: 'Suffix array (prefix doubling)',
  category: 'string',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log² n)', average: 'O(n log² n)', worst: 'O(n log² n)' },
    space: 'O(n)',
  },
  tags: ['suffix-array', 'prefix-doubling', 'sorting', 'ranks'],
  source: { ts: source },
  inputSchema: suffixSchema('banana'),
  generateInput: generateSuffixInput,
  run(input: TextInput) {
    const text = Array.from(input.text).slice(0, MAX_SUFFIX_TEXT);
    const n = text.length;
    if (n === 0) {
      const empty = GridTracer.empty(1, 1, { rowLabels: [''], colLabels: ['suffix'] });
      empty.line(3).say('The text is empty: there are no suffixes to sort.').setCell(0, 0, '-');
      empty.auxiliary('order', 'map', { suffixes: 0 });
      return empty.finish();
    }

    // One round per doubling, plus the first round that ranks by a single character.
    const rounds: number[] = [1];
    while ((rounds[rounds.length - 1] ?? 1) < n) rounds.push((rounds[rounds.length - 1] ?? 1) * 2);

    const t = GridTracer.fromCells(
      Array.from({ length: n }, () =>
        Array.from({ length: rounds.length + 1 }, (): CellValue => null),
      ),
      {
        rowLabels: Array.from({ length: n }, (_, i) => String(i)),
        colLabels: ['suffix', ...rounds.map((k) => `k=${String(k)}`)],
      },
    );

    t.line(3).say(
      `A suffix array is the ${plural(n, 'suffix')} of the text, sorted, kept as their start ` +
        'positions. Sorting them directly is expensive because two suffixes can share a long ' +
        'prefix and a comparison reads all of it. Prefix doubling never compares characters after ' +
        'the first round: it sorts by the first character, then reuses those ranks to sort by the ' +
        'first two, then the first four, doubling until the whole suffix is covered.',
    );
    for (let i = 0; i < n; i++) t.setCell(i, 0, suffixLabel(text, i));

    let rank = text.map((c) => c.codePointAt(0) ?? 0);
    const sa = Array.from({ length: n }, (_, i) => i);
    let rankComparisons = 0;
    const key = (i: number, k: number): [number, number] => [
      rank[i] ?? 0,
      i + k < n ? (rank[i + k] ?? 0) : -1,
    ];

    // One note per doubling round, so the scrubber names the prefix length being sorted by:
    // k=1, k=2, k=4, and so on until a round covers the whole suffix.
    //
    // Opened here rather than closing the round's own narration: a note is an emit, so a chained
    // one would take the line and the sentence for itself and leave the first `setCell` of the
    // round's column — the step that draws the round — silent. The sorting between emits
    // nothing, so the note is the round's first event either way and the tick does not move.
    rounds.forEach((k, round) => {
      t.phase(`k=${String(k)}`);
      if (round === 0) {
        // The first round needs no pairs: a single character is its own key.
        //
        // Ranked by code point, which is what the displayed listing says (`c.codePointAt(0)`)
        // and what the exported `buildSuffixArray` does — and so what `lcp-kasai` and
        // `longest-repeated-substring` sort by. `Array#sort` on single-character strings
        // compares UTF-16 code units instead, which puts a high surrogate before U+E000 to
        // U+FFFF: on a text holding an astral character and U+FFFD the two pages published
        // opposite orders for the same suffixes, and this page contradicted its own source.
        const distinct = [...new Set(text)].sort(
          (a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0),
        );
        const next = text.map((c) => distinct.indexOf(c));
        sa.sort((a, b) => {
          rankComparisons++;
          return (next[a] ?? 0) - (next[b] ?? 0) || a - b;
        });
        rank = next;
        t.line(2).say(
          `Round 1 ranks each suffix by its first character alone. ` +
            `${plural(distinct.length, 'distinct character')} means ranks 0 to ` +
            `${String(distinct.length - 1)}, and suffixes starting with the same character all ` +
            'share a rank — the ties are what the next rounds break.',
        );
      } else {
        // The shift is the prefix length from the round before, not the one being reached: a key
        // of (rank of i, rank of i + k/2) glues two halves of k/2 characters into k.
        const shift = k / 2;
        sa.sort((a, b) => {
          rankComparisons++;
          return cmp(key(a, shift), key(b, shift));
        });
        const next = Array.from({ length: n }, () => 0);
        let r = 0;
        for (let i = 0; i < n; i++) {
          const here = sa[i] ?? 0;
          if (i > 0 && cmp(key(sa[i - 1] ?? 0, shift), key(here, shift)) !== 0) r++;
          next[here] = r;
        }
        // The suffixes that still share a rank with another one: the sizes of the rank groups
        // larger than one, added up. n minus the number of distinct ranks counts something else
        // — the splits still owed — and reads as a tie count that the rank column contradicts,
        // because a tied pair is two suffixes tying, not one.
        const groups = new Map<number, number>();
        for (const value of next) groups.set(value, (groups.get(value) ?? 0) + 1);
        const tied = [...groups.values()]
          .filter((size) => size > 1)
          .reduce((sum, size) => sum + size, 0);
        t.line(6).say(
          `Round ${String(round + 1)} sorts by the first ${plural(k, 'character')}. The key for ` +
            `suffix i is the pair (rank of i, rank of i + ${String(k / 2)}) from the round before ` +
            `— the first half and the second half, each already ranked. Comparing two of those ` +
            'is comparing two small numbers, whatever the suffixes look like. ' +
            (tied === 0
              ? 'Every rank is now distinct, so the order is settled.'
              : `${plural(tied, 'suffix', 'suffixes')} still tie.`),
        );
        rank = next;
      }

      for (let i = 0; i < n; i++) t.setCell(i, round + 1, rank[i] ?? 0);
      t.highlightCell(
        Array.from({ length: n }, (_, i): CellRef => [i, round + 1]),
        'compare',
      );
    });

    const naive = naiveSuffixArray(text.join(''));
    t.line(14)
      .say(
        `Sorted: the suffixes in order are ${sa
          .map((i) => `"${text.slice(i).join('')}"`)
          .join(', ')}. Only the first round read the text at all, turning each of its ` +
          `${plural(n, 'character')} into a rank, and not one of the sorts ` +
          `compared anything but numbers: ${plural(rankComparisons, 'comparison')} in all, ` +
          `counting every round including the first, and a comparison of two numbers ` +
          `costs the same whatever the suffixes look like. Sorting them as strings instead would ` +
          `have read ${plural(naive.comparisons, 'character')}: fewer comparisons, but each one ` +
          'unbounded, because two suffixes sharing a long prefix make a single comparison do a ' +
          'lot of reading. At this length the trade is not worth making; the point is ' +
          'that the doubling has no bad case and the string sort does.',
      )
      .highlightCell(
        sa.map((i): CellRef => [i, rounds.length]),
        'found',
      );
    t.auxiliary('order', 'map', {
      'sorted order': sa.join(', '),
      rounds: rounds.length,
      'characters read': n,
      'rank comparisons': rankComparisons,
      'characters a string sort would compare': naive.comparisons,
    });
    return t.finish();
  },
});
