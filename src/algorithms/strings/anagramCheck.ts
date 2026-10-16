import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { generateWordPair, MAX_WORD, wordPairSchema, type PairOfWords } from './toolsInput';

const source = `function isAnagram(a: string, b: string): boolean {
  if (a.length !== b.length) return false;   // settled without reading a letter
  const count = new Map();
  for (const c of a) count.set(c, (count.get(c) ?? 0) + 1);
  for (const c of b) count.set(c, (count.get(c) ?? 0) - 1);
  for (const n of count.values()) {
    if (n !== 0) return false;               // one letter over or short is enough
  }
  return true;
}
`;

export const anagramCheck = defineAlgorithm({
  id: 'anagram-check',
  name: 'Anagram check',
  category: 'string',
  structure: 'grid',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(k)' },
  tags: ['counting', 'anagram', 'hash-map'],
  source: { ts: source },
  inputSchema: wordPairSchema('listen', 'silent'),
  generateInput: generateWordPair,
  run(input: PairOfWords) {
    const a = Array.from(input.a).slice(0, MAX_WORD);
    const b = Array.from(input.b).slice(0, MAX_WORD);
    const letters = [...new Set([...a, ...b])].sort();
    const column = new Map(letters.map((c, i) => [c, i]));
    const width = Math.max(1, letters.length);

    const t = GridTracer.fromCells(
      Array.from({ length: 3 }, () => Array.from({ length: width }, (): CellValue => 0)),
      {
        rowLabels: ['a', 'b', 'a-b'],
        colLabels: letters.length === 0 ? [' '] : letters,
      },
    );

    if (a.length !== b.length) {
      t.line(2)
        .say(
          `"${a.join('')}" has ${plural(a.length, 'letter')} and "${b.join('')}" has ` +
            `${plural(b.length, 'letter')}. An anagram is a rearrangement, so the lengths have to ` +
            'match — this is settled without looking at a single letter.',
        )
        .highlightCell(
          Array.from({ length: width }, (_, c): CellRef => [2, c]),
          'error',
        );
      t.auxiliary('check', 'map', {
        a: a.join(''),
        b: b.join(''),
        anagram: 'no',
        'letters read': 0,
      });
      return t.finish();
    }

    t.line(3)
      .say(
        'Two words are anagrams when they use the same letters the same number of times. ' +
          'Counting is enough: add one for every letter of the first word, take one away for ' +
          'every letter of the second, and the answer is whether anything is left over. Sorting ' +
          'both words also works, and costs a log factor this does not.',
      )
      // Emitted, not merely armed: the first letter read arms its own step before anything has
      // been emitted, so this opening was discarded unread.
      .note('count, do not sort');

    const counts = letters.map(() => 0);
    const tally = letters.map(() => 0);
    let read = 0;

    // The two passes are the run's two halves, and the scrubber names each: the tally goes up
    // over the first word and back down over the second. These stand on their own rather than
    // riding the step each introduces, because a note is an emit and would take the line and the
    // sentence off the letter being read; the first also stands apart from the opening above,
    // because a note on the very first step marks where the axis already starts and is dropped.
    //
    // Two empty words are legal — the fields have no minimum — and reach here rather than taking
    // the length shortcut, which only fires when the lengths differ. Both passes are then empty,
    // so the names would sit on two stretches with nothing in them; gated, the five-step run
    // goes plain. The lengths agree by now, so the first word's length settles both.
    const namePhases = a.length > 0;
    if (namePhases) t.phase('count a');
    for (const c of a) {
      const at = column.get(c) ?? 0;
      counts[at] = (counts[at] ?? 0) + 1;
      tally[at] = (tally[at] ?? 0) + 1;
      read++;
      t.line(4)
        .say(`'${c}' in the first word: its count goes up to ${String(counts[at] ?? 0)}.`)
        .setCell(0, at, counts[at] ?? 0);
      t.setCell(2, at, tally[at] ?? 0);
    }

    const bCounts = letters.map(() => 0);
    if (namePhases) t.phase('count b');
    for (const c of b) {
      const at = column.get(c) ?? 0;
      bCounts[at] = (bCounts[at] ?? 0) + 1;
      tally[at] = (tally[at] ?? 0) - 1;
      read++;
      t.line(5)
        .say(
          `'${c}' in the second word: its count goes up to ${String(bCounts[at] ?? 0)}, and the ` +
            `difference moves to ${String(tally[at] ?? 0)}.`,
        )
        .setCell(1, at, bCounts[at] ?? 0);
      t.setCell(2, at, tally[at] ?? 0);
    }

    const wrong = tally.flatMap((n, c): CellRef[] => (n === 0 ? [] : [[2, c]]));
    const answer = wrong.length === 0;

    t.line(answer ? 9 : 7)
      .say(
        answer
          ? `Every difference is zero: the two words use exactly the same letters, so ` +
              `"${a.join('')}" and "${b.join('')}" are anagrams. It took ` +
              `${plural(read, 'letter')} read and one pass over the counts.`
          : `${plural(wrong.length, 'letter')} ${wrong.length === 1 ? 'does' : 'do'} not balance, ` +
              `so these are not anagrams. Any single non-zero difference is enough — there is no ` +
              'need to look at the rest.',
      )
      .highlightCell(
        answer ? Array.from({ length: width }, (_, c): CellRef => [2, c]) : wrong,
        answer ? 'found' : 'error',
      );
    t.auxiliary('check', 'map', {
      a: a.join(''),
      b: b.join(''),
      'distinct letters': letters.length,
      anagram: answer ? 'yes' : 'no',
      'letters read': read,
    });
    return t.finish();
  },
});
