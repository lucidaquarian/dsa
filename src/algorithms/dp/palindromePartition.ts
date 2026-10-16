import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { generatePartition, partitionSchema, textOf } from './intervalInput';

const source = `function minCuts(s: string): number {
  const n = s.length;
  const pal = Array.from({ length: n }, () => new Array(n).fill(false));
  for (let len = 1; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      pal[i][j] = s[i] === s[j] && (len < 3 || pal[i + 1][j - 1]);
    }
  }
  const cuts = new Array(n + 1).fill(Infinity);
  cuts[0] = -1;
  for (let j = 1; j <= n; j++)
    for (let i = 0; i < j; i++)
      if (pal[i][j - 1]) cuts[j] = Math.min(cuts[j], cuts[i] + 1);
  return cuts[n];
}
`;

export const palindromePartition = defineAlgorithm({
  id: 'palindrome-partitioning',
  name: 'Palindrome partitioning',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(n²)',
  },
  tags: ['interval-dp', '2d-table', 'strings', 'palindrome'],
  source: { ts: source },
  inputSchema: partitionSchema,
  generateInput: (seed) => generatePartition(seed),
  run(input: { text?: string }) {
    const text = textOf({ text: input.text ?? 'aabxbaa' }).slice(0, 12);
    const n = text.length;
    const labels = Array.from({ length: n }, (_, i) => `${String(i)}${text[i] ?? ''}`);
    const t = GridTracer.empty(n, n, { rowLabels: labels, colLabels: labels, fill: null });
    const pal = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    const yes: CellRef[] = [];
    const no: CellRef[] = [];

    t.line(3)
      .say(
        `"${text}". Cell [i][j] will say whether the slice from i to j reads the same both ways. ` +
          `Filling it by increasing length is what makes it cheap: a slice is a palindrome when ` +
          `its two ends match and the slice inside them already is, which the table has answered ` +
          `one length earlier.`,
      )
      // Emitted rather than merely armed. `line()` and `say()` set up the next event, and the
      // first cell of the loop below set up its own before anything had been emitted, so this
      // opening was discarded unread — and line 3 was never pointed at.
      //
      // A note rather than a phase, deliberately: this is event 0, the step the axis's own left
      // end already is, so a tick here would be dropped whatever it said. It is the narration
      // anchor for line 3 and nothing else.
      .note('the table to fill');

    for (let len = 1; len <= n; len++) {
      for (let i = 0; i + len - 1 < n; i++) {
        const j = i + len - 1;
        const ends = text[i] === text[j];
        const inner = len < 3 || (pal[i + 1]?.[j - 1] ?? false);
        const isPal = ends && inner;
        const row = pal[i];
        if (row) row[j] = isPal;
        // A slice of three or more characters is the first that has an inside to ask about.
        const consults = len >= 3 && ends;
        if (consults) {
          t.line(7).say(
            `"${text.slice(i, j + 1)}": the ends match, and the inside "${text.slice(i + 1, j)}" ` +
              (inner
                ? 'is a palindrome, so this one is too.'
                : 'is not, so this one is not either.'),
          );
        } else {
          t.line(7).say(
            `"${text.slice(i, j + 1)}": ` +
              (len === 1
                ? 'one character, a palindrome by itself.'
                : ends
                  ? 'two matching characters, so a palindrome.'
                  : 'the ends differ, so no.'),
          );
        }
        // Two phases: the table, filled by increasing length, and the pass that reads it. This
        // tick sits where the lengths start consulting the table rather than the characters,
        // and it takes the line and sentence armed just above it.
        if (len === 3 && i === 0) t.phase('len ≥ 3');
        if (consults) t.dependency([i, j], [[i + 1, j - 1]]);
        t.setCell(i, j, isPal ? 'yes' : '·');
        (isPal ? yes : no).push([i, j]);
        // Both groups re-emitted every step: a highlight replaces its style's whole group.
        t.highlightCell([...yes], 'sorted');
        t.highlightCell([...no], 'muted');
      }
    }

    // Second pass: the fewest cuts, read off the palindrome table.
    //
    // It used to run in silence. The page emitted the table filling, then one summary event, and
    // the summary said "the second pass walks the string once more, asking at each position which
    // earlier position it could have been cut at" — describing a walk the animation never showed.
    // Of sixteen lines of code the highlight only ever sat on two. So the pass narrates itself:
    // one step per position, pointing at the line doing the work and at the cell it consults.
    const cuts = Array.from({ length: n + 1 }, () => Number.POSITIVE_INFINITY);
    const from = Array.from({ length: n + 1 }, () => 0);
    cuts[0] = -1;
    t.line(10)
      .say(
        `The table is full. The second pass reads it: \`cuts[j]\` is the fewest cuts the first j ` +
          `characters need, and every question it asks is a cell already answered above.`,
      )
      .phase('read cuts');
    for (let j = 1; j <= n; j++) {
      let best = -1;
      for (let i = 0; i < j; i++)
        if ((pal[i]?.[j - 1] ?? false) && (cuts[i] ?? 0) + 1 < (cuts[j] ?? 0)) {
          cuts[j] = (cuts[i] ?? 0) + 1;
          from[j] = i;
          best = i;
        }
      const answer = cuts[j] ?? 0;
      const prefix = text.slice(0, j);
      // `best` is where the last piece starts, so the cut goes *before* it, not after it — and
      // when the answer is zero there is no cut to describe at all, only a prefix that already
      // reads the same both ways. The unreachable arm is kept for the type rather than the case:
      // a single character is a palindrome, so i = j - 1 always improves on infinity.
      t.line(14)
        .say(
          best === -1
            ? `"${prefix}" cannot be cut into palindromes from anywhere yet.`
            : answer === 0
              ? `"${prefix}" reads the same both ways, so it needs no cuts at all — the cell at ` +
                `[0][${String(j - 1)}] is the one that says so.`
              : `"${prefix}" takes ${plural(answer, 'cut')}. The last piece is ` +
                `"${text.slice(best, j)}", so the final cut goes just before ${String(best)} — ` +
                `and that piece being a palindrome is the cell at [${String(best)}][${String(j - 1)}].`,
        )
        .highlightCell(best === -1 ? [] : [[best, j - 1] as CellRef], 'compare');
    }
    t.highlightCell([], 'compare');

    const pieces: string[] = [];
    for (let at = n; at > 0; at = from[at] ?? 0) pieces.unshift(text.slice(from[at] ?? 0, at));
    const answer = cuts[n] ?? 0;
    t.line(15)
      .say(
        `${plural(answer, 'cut')}: ${pieces.join(' | ')}. The second pass walks the string once ` +
          `more, asking at each position which earlier position it could have been cut at — and ` +
          `every one of those questions is a cell the first pass already answered.`,
      )
      .highlightCell(
        pieces.map((piece, k) => {
          const start = pieces.slice(0, k).reduce((sum, p) => sum + p.length, 0);
          return [start, start + piece.length - 1] as CellRef;
        }),
        'found',
      );
    t.auxiliary('result', 'map', {
      cuts: answer,
      pieces: pieces.join(' '),
      palindromes: yes.length,
    });
    return t.finish();
  },
});
