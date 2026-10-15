import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { kasaiLcpArray } from './kasaiShared';
import { buildSuffixArray } from './suffixArray';
import { generateSuffixInput, MAX_SUFFIX_TEXT, suffixSchema, type TextInput } from './textInput';

const source = `function kasai(s: string, sa: number[]): number[] {
  const rank = [];
  for (let r = 0; r < sa.length; r++) rank[sa[r]] = r;
  const lcp = new Array(sa.length).fill(0);
  let k = 0;                                          // carried from the previous suffix
  for (let i = 0; i < s.length; i++) {
    if (rank[i] === sa.length - 1) { k = 0; continue; }
    const j = sa[rank[i] + 1];                        // the next suffix in sorted order
    while (i + k < s.length && j + k < s.length && s[i + k] === s[j + k]) k++;
    lcp[rank[i]] = k;
    if (k > 0) k--;                                   // dropping the first character costs one
  }
  return lcp;
}
`;

/** Every adjacent pair compared from scratch — the obvious way, and the one Kasai improves on. */
export function naiveLcp(
  text: readonly string[],
  sa: readonly number[],
): {
  lcp: number[];
  comparisons: number;
} {
  const lcp = sa.map(() => 0);
  let comparisons = 0;
  for (let r = 0; r + 1 < sa.length; r++) {
    const a = sa[r] ?? 0;
    const b = sa[r + 1] ?? 0;
    let length = 0;
    while (a + length < text.length && b + length < text.length) {
      comparisons++;
      if (text[a + length] !== text[b + length]) break;
      length++;
    }
    if (a + length >= text.length || b + length >= text.length) comparisons++;
    lcp[r] = length;
  }
  return { lcp, comparisons };
}

const suffixLabel = (text: readonly string[], start: number): string => {
  const rest = text.slice(start).join('');
  return rest.length > 6 ? `${rest.slice(0, 5)}.` : rest;
};

export const kasaiLcp = defineAlgorithm({
  id: 'lcp-kasai',
  name: "Longest common prefix array (Kasai's algorithm)",
  category: 'string',
  structure: 'grid',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['suffix-array', 'lcp', 'kasai', 'linear-time'],
  source: { ts: source },
  inputSchema: suffixSchema('mississippi'),
  generateInput: generateSuffixInput,
  run(input: TextInput) {
    const text = Array.from(input.text).slice(0, MAX_SUFFIX_TEXT);
    const n = text.length;
    if (n === 0) {
      const empty = GridTracer.empty(1, 2, { rowLabels: [''], colLabels: ['suffix', 'lcp'] });
      empty.line(4).say('The text is empty: there is nothing to compare.').setCell(0, 0, '-');
      empty.auxiliary('lcp', 'map', { 'longest common prefix': 0 });
      return empty.finish();
    }

    const sa = buildSuffixArray(text);

    const cells: CellValue[][] = sa.map((start) => [suffixLabel(text, start), null]);
    const t = GridTracer.fromCells(cells, {
      rowLabels: sa.map((start) => String(start)),
      colLabels: ['suffix', 'lcp'],
    });

    t.line(4)
      .say(
        'The suffixes are already sorted, so any two that share a prefix are neighbours. lcp[r] ' +
          'is how much suffix r and the one below it share. Working them out one pair at a time ' +
          'would be quadratic; Kasai gets all of them in one pass by walking the suffixes in ' +
          'the order they appear in the text rather than in sorted order.',
      )
      // Emitted, not merely armed: the first step arms its own sentence before anything has
      // been emitted, so this opening was discarded unread.
      .note('one pass, not one pair at a time');

    const { lcp, steps, comparisons } = kasaiLcpArray(text, sa);

    for (const step of steps) {
      if (step.next === -1) {
        t.line(7)
          .say(
            `Suffix ${String(step.start)} is last in sorted order, so it has no neighbour below ` +
              'it. The carried overlap resets to 0.',
          )
          .highlightCell([[step.rank, 0]], 'compare');
        // A dash rather than a blank: the cell has no meaning, and an empty one reads as a
        // number the walk forgot to work out.
        t.setCell(step.rank, 1, '-');
        continue;
      }
      t.line(9)
        .say(
          `Suffix ${String(step.start)} sits at rank ${String(step.rank)}; its neighbour below is ` +
            `suffix ${String(step.next)}. ${
              step.carried === 0
                ? 'Nothing is carried in, so the comparison starts at the first character.'
                : `${plural(step.carried, 'character')} carried in from the last suffix, so the ` +
                  'comparison starts there rather than at the beginning — that saving is the ' +
                  'whole algorithm.'
            } They share ${plural(step.lcp, 'character')}: "${text
              .slice(step.start, step.start + step.lcp)
              .join('')}".`,
        )
        .highlightCell(
          [
            [step.rank, 0],
            [step.rank + 1, 0],
          ],
          'compare',
        );
      t.setCell(step.rank, 1, step.lcp);

      if (step.lcp > 0) {
        // `step.start` is the walk's index into the text, so `start + 1 === n` is the last round:
        // there is no suffix at `start + 1` to move to and nothing left to carry into.
        const last = step.start + 1 === n;
        t.line(11)
          .say(
            last
              ? `Suffix ${String(step.start)} is the last one in text order, so the walk stops ` +
                  'here and there is no next round for the carry to reach. That carry is why ' +
                  'the total work is linear — it falls by one per step and rises only when a ' +
                  'comparison succeeds.'
              : `Moving to suffix ${String(step.start + 1)} drops the first character of both, ` +
                  `so their shared prefix can lose at most one: carry ${String(step.lcp - 1)} ` +
                  'into the next round. That bound is why the total work is linear — the ' +
                  'carried value falls by one per step and rises only when a comparison ' +
                  'succeeds.',
          )
          // Emitted, not merely armed: the next step arms its own sentence, so the one
          // explaining why the whole pass is linear was thrown away on every round.
          .note(last ? 'no next round to carry into' : 'carry it forward');
      }
    }

    const naive = naiveLcp(text, sa);
    let best = 0;
    for (let r = 0; r < n; r++) if ((lcp[r] ?? 0) > (lcp[best] ?? 0)) best = r;
    const longest = text.slice(sa[best] ?? 0, (sa[best] ?? 0) + (lcp[best] ?? 0)).join('');

    t.line(13)
      .say(
        `Every neighbouring pair is measured: ${plural(comparisons, 'character comparison')} in ` +
          `all, against ${String(naive.comparisons)} for measuring each pair from scratch. The ` +
          `largest entry is ${String(lcp[best] ?? 0)}${
            longest.length === 0 ? '' : `, for "${longest}"`
          } — which is also the longest substring that occurs twice, since any repeat is a shared ` +
          'prefix of two suffixes, and sorted suffixes put those two side by side.',
      )
      .highlightCell(
        Array.from({ length: n }, (_, r): CellRef => [r, 1]),
        'visited',
      );
    t.highlightCell(
      [
        [best, 1],
        [best, 0],
        [best + 1 < n ? best + 1 : best, 0],
      ],
      'found',
    );
    t.auxiliary('lcp', 'map', {
      'lcp array': lcp.slice(0, n - 1).join(', '),
      'largest overlap': lcp[best] ?? 0,
      'character comparisons': comparisons,
      'measuring each pair separately': naive.comparisons,
    });
    return t.finish();
  },
});
