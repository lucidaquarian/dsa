import { plural } from '@/engine/describe';
import { createArraySnapshot } from '@/engine/reducers/array';
import { gridFromCells } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { codePoints, CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { kasaiLcpArray } from './kasaiShared';
import { buildSuffixArray } from './suffixArray';
import { generateSuffixInput, MAX_SUFFIX_TEXT, suffixSchema, type TextInput } from './textInput';

const source = `function longestRepeated(s: string): string {
  const sa = suffixArray(s);
  const lcp = kasai(s, sa);           // lcp[r] = overlap of neighbours r and r + 1
  let best = 0;
  for (let r = 0; r + 1 < sa.length; r++) {
    if (lcp[r] > lcp[best]) best = r; // a repeat is a prefix two sorted suffixes share
  }
  return s.slice(sa[best], sa[best] + lcp[best]);
}
`;

const TXT = 'text';
const TBL = 'suffixes';
const txt = (event: EventMap['array']): PanelEvent => ({ name: TXT, kind: 'array', event });
const tbl = (event: EventMap['grid']): PanelEvent => ({ name: TBL, kind: 'grid', event });

const suffixLabel = (text: readonly string[], start: number): string => {
  const rest = text.slice(start).join('');
  return rest.length > 6 ? `${rest.slice(0, 5)}.` : rest;
};

export const longestRepeatedSubstring = defineAlgorithm({
  id: 'longest-repeated-substring',
  name: 'Longest repeated substring',
  category: 'string',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n log² n)', average: 'O(n log² n)', worst: 'O(n log² n)' },
    space: 'O(n)',
  },
  tags: ['suffix-array', 'lcp', 'repeats'],
  source: { ts: source },
  inputSchema: suffixSchema('abracadabra'),
  generateInput: generateSuffixInput,
  run(input: TextInput) {
    const text = Array.from(input.text).slice(0, MAX_SUFFIX_TEXT);
    const n = text.length;
    // Built before the tracer so the table's rows can be labelled with the start positions they
    // hold: a suffix table with a blank gutter hides the answer the page is looking for.
    const sa = n < 2 ? [] : buildSuffixArray(text);
    const { lcp } = n < 2 ? { lcp: [] as number[] } : kasaiLcpArray(text, sa);
    const t = CompositeTracer.of(
      [
        {
          name: TXT,
          kind: 'array',
          title: 'Text',
          state: createArraySnapshot(codePoints(text.join('')), { mode: 'chars' }),
        },
        {
          name: TBL,
          kind: 'grid',
          title: 'Suffixes in order, with the overlap to the next',
          state: gridFromCells(
            n < 2 ? [[null, null]] : Array.from({ length: n }, (): CellValue[] => [null, null]),
            {
              rowLabels: n < 2 ? [''] : sa.map(String),
              colLabels: ['suffix', 'lcp'],
            },
          ),
        },
      ],
      // The composite divides a fixed height between its panels and clips what does not fit, so a
      // table this tall squeezes the text panel to nothing on a phone. Two to one leaves the text
      // legible everywhere; the table is the one that scrolls out of view on a narrow screen.
      { weights: [1, 2], direction: 'column' },
    );

    if (n < 2) {
      t.line(4)
        .say('A text this short has nothing that can repeat.')
        .auxiliary('repeat', 'map', { 'longest repeated substring': 'none' });
      return t.finish();
    }

    t.line(3).say(
      'Every repeated substring is a prefix shared by two suffixes — one starting at each ' +
        'occurrence. Sorting the suffixes puts any two that share a prefix next to each other, so ' +
        'the longest repeat has to be the largest entry of the overlap array. The whole search is ' +
        'one walk down a column.',
    );
    for (let r = 0; r < n; r++) {
      t.panels(tbl({ type: 'setCell', row: r, col: 0, value: suffixLabel(text, sa[r] ?? 0) }));
    }
    // The run falls into three stretches, and the scrubber names the last two: the suffixes in
    // sorted order, then the overlap of each neighbouring pair, then the walk down that column.
    // The first needs no tick — it starts where the axis does, which the axis drops.
    t.phase('overlaps');
    for (let r = 0; r + 1 < n; r++) {
      t.panels(tbl({ type: 'setCell', row: r, col: 1, value: lcp[r] ?? 0 }));
    }
    // The last suffix has nothing below it to overlap with, so its cell holds a dash rather than
    // a blank that reads as a number the page forgot to fill in.
    t.panels(tbl({ type: 'setCell', row: n - 1, col: 1, value: '-' }));

    let best = 0;
    t.phase('scan lcp');
    for (let r = 0; r + 1 < n; r++) {
      const here = lcp[r] ?? 0;
      // Read before `best` can move: afterwards `lcp[best]` is this round's overlap, so the
      // sentence below would have no way to name the one it beat.
      const previous = lcp[best] ?? 0;
      const improved = here > previous;
      if (improved) best = r;
      t.line(5)
        .say(
          `Rank ${String(r)} and rank ${String(r + 1)} share ${plural(here, 'character')}. ` +
            (improved
              ? `That beats the ${String(previous)} before it, so ` +
                `"${text.slice(sa[r] ?? 0, (sa[r] ?? 0) + here).join('')}" is the best repeat so far.`
              : `The best so far is still ${plural(previous, 'character')}.`),
        )
        .panels(
          tbl({
            type: 'highlightCell',
            cells: [
              [r, 1],
              [r, 0],
              [r + 1, 0],
            ] as CellRef[],
            style: 'compare',
          }),
          tbl({
            type: 'highlightCell',
            cells: [
              [best, 1],
              [best, 0],
            ] as CellRef[],
            style: 'found',
          }),
        );
    }

    const length = lcp[best] ?? 0;
    const first = sa[best] ?? 0;
    const second = sa[best + 1] ?? 0;
    const answer = text.slice(first, first + length).join('');

    t.line(8)
      .say(
        length === 0
          ? 'No two suffixes share even a first character, so nothing in this text repeats.'
          : `The largest overlap is ${String(length)}, between the suffixes starting at ` +
              `${String(first)} and ${String(second)} — so "${answer}" occurs at both of those ` +
              'positions and is the longest substring that occurs more than once. Nothing had to ' +
              'be searched for: sorting the suffixes had already put the two copies side by side.',
      )
      .panels(
        txt({
          type: 'highlight',
          indices: [
            ...Array.from({ length }, (_, k) => first + k),
            ...Array.from({ length }, (_, k) => second + k),
          ],
          style: 'found',
        }),
      );
    t.auxiliary('repeat', 'map', {
      'longest repeated substring': answer.length === 0 ? 'none' : answer,
      'its length': length,
      'occurs at': length === 0 ? '-' : [first, second].sort((a, b) => a - b).join(', '),
      'suffixes sorted': n,
    });
    return t.finish();
  },
});
