import { plural } from '@/engine/describe';
import { createArraySnapshot } from '@/engine/reducers/array';
import { defineAlgorithm } from '@/engine/registry';
import { codePoints, CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { cleanPattern, generatePatternInput, patternSchema, type PatternInput } from './input';

const source = `function boyerMoore(text: string, p: string): number[] {
  const last = new Map();                        // last index of each character in p
  for (let i = 0; i < p.length; i++) last.set(p[i], i);
  const gs = goodSuffix(p);                      // how far a matched suffix lets us jump
  const out = [];
  for (let s = 0; s <= text.length - p.length; ) {
    let j = p.length - 1;
    while (j >= 0 && p[j] === text[s + j]) j--;  // compare right to left
    if (j < 0) { out.push(s); s += gs[0]; }
    else {
      const bad = j - (last.get(text[s + j]) ?? -1);
      s += Math.max(bad, gs[j + 1]);             // whichever rule jumps further
    }
  }
  return out;
}
`;

const PAT = 'pattern';
const TXT = 'text';
const pat = (event: EventMap['array']): PanelEvent => ({ name: PAT, kind: 'array', event });
const txt = (event: EventMap['array']): PanelEvent => ({ name: TXT, kind: 'array', event });

/**
 * shift[j] is how far to move when the mismatch leaves p[j..] already matched. Built from the
 * pattern's borders, so a suffix that reappears earlier in the pattern lines that copy up instead
 * of stepping past it.
 */
export function buildGoodSuffix(p: readonly number[]): number[] {
  const m = p.length;
  const shift = Array.from({ length: m + 1 }, () => 0);
  const border = Array.from({ length: m + 1 }, () => 0);
  let i = m;
  let j = m + 1;
  border[i] = j;
  while (i > 0) {
    while (j <= m && p[i - 1] !== p[j - 1]) {
      if (shift[j] === 0) shift[j] = j - i;
      j = border[j] ?? m + 1;
    }
    i--;
    j--;
    border[i] = j;
  }
  j = border[0] ?? m;
  for (i = 0; i <= m; i++) {
    if (shift[i] === 0) shift[i] = j;
    if (i === j) j = border[j] ?? m;
  }
  return shift;
}

export const boyerMoore = defineAlgorithm({
  id: 'boyer-moore',
  name: 'Boyer-Moore',
  category: 'string',
  structure: 'composite',
  complexity: { time: { best: 'O(n / m)', average: 'O(n)', worst: 'O(n·m)' }, space: 'O(m + k)' },
  tags: ['pattern-matching', 'bad-character', 'good-suffix', 'skipping'],
  source: { ts: source },
  inputSchema: patternSchema('here is a simple example', 'example'),
  generateInput: generatePatternInput,
  run(input: PatternInput) {
    const { text, pattern } = cleanPattern(input);
    const p = codePoints(pattern.join(''));
    const codes = codePoints(text.join(''));
    const m = p.length;
    const n = codes.length;

    const t = CompositeTracer.of(
      [
        {
          name: PAT,
          kind: 'array',
          title: 'Pattern and its good-suffix shifts',
          state: createArraySnapshot(p, { mode: 'chars' }),
        },
        {
          name: TXT,
          kind: 'array',
          title: 'Text',
          state: createArraySnapshot(codes, { mode: 'chars' }),
        },
      ],
      { weights: [1, 2], direction: 'column' },
    );

    if (n === 0 || m === 0 || m > n) {
      t.line(6)
        .say('The pattern does not fit in the text: nothing to search.')
        .auxiliary('rules', 'map', { matches: 'none' });
      return t.finish();
    }

    const last = new Map<number, number>();
    for (let i = 0; i < m; i++) last.set(p[i] ?? 0, i);
    const gs = buildGoodSuffix(p);

    t.line(3)
      .say(
        'Boyer-Moore compares the pattern to the text from the right, and its speed comes from ' +
          'what a mismatch tells you. Two rules propose a jump and the larger one is taken, so ' +
          'the pattern can skip past characters it never looked at — which is why it gets faster ' +
          'as the pattern gets longer.',
      )
      .panels(
        pat({ type: 'aux', values: gs.slice(1) }),
        txt({ type: 'window', values: p, offset: 0 }),
      );

    const lastTable: Record<string, string> = {};
    for (const [code, index] of last) lastTable[String.fromCodePoint(code)] = String(index);

    let s = 0;
    let comparisons = 0;
    let alignments = 0;
    const matches: number[] = [];
    const tried: number[] = [];
    // Highlights replace per style, so the text cells of every match found so far have to be
    // re-sent: marking only the newest one says the earlier occurrences were never found.
    const foundCells: number[] = [];

    while (s <= n - m) {
      alignments++;
      tried.push(s);
      let j = m - 1;
      t.line(7)
        .say(`Alignment at text index ${String(s)}. Start from the pattern's last character.`)
        .panels(
          txt({ type: 'window', values: p, offset: s }),
          txt({ type: 'pointer', name: 's', index: s }),
        );

      while (j >= 0 && p[j] === codes[s + j]) {
        comparisons++;
        t.line(8)
          .say(
            `'${String.fromCodePoint(p[j] ?? 0)}' matches at text index ${String(s + j)}: keep ` +
              'walking left.',
          )
          .panels(
            txt({ type: 'compare', indices: [s + j, s + j] }),
            pat({ type: 'pointer', name: 'j', index: j }),
            txt({
              type: 'highlightWindow',
              indices: Array.from({ length: m - j }, (_, k) => j + k),
              style: 'compare',
            }),
          );
        j--;
      }

      if (j < 0) {
        matches.push(s);
        for (let k = 0; k < m; k++) if (!foundCells.includes(s + k)) foundCells.push(s + k);
        const jump = gs[0] ?? 1;
        t.line(9)
          .say(
            `Every character matched: the pattern occurs at ${String(s)}. Shift by ` +
              `${plural(jump, 'place')} and carry on looking.`,
          )
          .panels(
            txt({
              type: 'highlightWindow',
              indices: Array.from({ length: m }, (_, k) => k),
              style: 'found',
            }),
            txt({ type: 'highlight', indices: [...foundCells], style: 'found' }),
          );
        s += jump;
        continue;
      }

      comparisons++;
      const mismatch = codes[s + j] ?? 0;
      const character = String.fromCodePoint(mismatch);
      const lastAt = last.get(mismatch) ?? -1;
      const bad = j - lastAt;
      const good = gs[j + 1] ?? 1;
      const jump = Math.max(bad, good);

      t.line(11)
        .say(
          `'${character}' in the text does not match '${String.fromCodePoint(p[j] ?? 0)}' in the ` +
            `pattern. Bad character rule: ${
              lastAt === -1
                ? `'${character}' is nowhere in the pattern, so the whole pattern can move past ` +
                  `it — ${plural(bad, 'place')}`
                : `the pattern's own '${character}' is at index ${String(lastAt)}, so lining that ` +
                  `up under the text means moving ${plural(bad, 'place')}`
            }.`,
        )
        .panels(
          txt({ type: 'compare', indices: [s + j, s + j] }),
          pat({ type: 'pointer', name: 'j', index: j }),
          txt({ type: 'highlight', indices: [s + j], style: 'error' }),
        );

      const matched = pattern.slice(j + 1).join('');
      const tail = String.fromCodePoint(p[m - 1] ?? 0);
      t.line(12)
        .say(
          `Good suffix rule: ${
            j === m - 1
              ? `nothing had matched yet, so the rule has only the mismatch to use: the text ` +
                `here is not '${tail}', so none of the '${tail}'s the pattern ends with can sit ` +
                `here either — ${plural(good, 'place')}`
              : good <= j + 1
                ? `'${matched}' had already matched, and the next place that suffix could sit ` +
                  `without walking into the same mismatch is ${plural(good, 'place')} along`
                : good < m
                  ? `'${matched}' had already matched, but it does not fit anywhere else in ` +
                    `the pattern without walking into the same mismatch, so the pattern slides ` +
                    `until its own opening lines up with the end of what matched — ` +
                    plural(good, 'place')
                  : `'${matched}' had already matched, but no copy of it sits further left ` +
                    `that avoids the same mismatch, and the pattern does not begin with any ` +
                    `tail of it either, so it slides clear of the match altogether — ` +
                    plural(good, 'place')
          }. The larger of the two wins: shift by ${plural(jump, 'place')}. ${
            bad <= 0
              ? 'The bad character rule went backwards here, which is why the good suffix rule ' +
                'has to be there — a shift is never allowed to be less than one.'
              : bad > good
                ? 'The bad character rule wins this time.'
                : bad === good
                  ? 'Both rules agree.'
                  : 'The good suffix rule wins this time.'
          }`,
        )
        .panels(pat({ type: 'highlight', indices: [j], style: 'error' }));

      s += jump;
    }

    const skipped = n - m + 1 - alignments;
    t.line(15)
      .say(
        matches.length === 0
          ? `The pattern does not occur. It took ${plural(comparisons, 'comparison')} across ` +
              `${plural(alignments, 'alignment')}, skipping ${plural(skipped, 'position')} without ` +
              'looking at them at all.'
          : `Found at ${matches.join(', ')}. That took ${plural(comparisons, 'comparison')} ` +
              `across ${plural(alignments, 'alignment')}: ${plural(skipped, 'position')} were ` +
              'never tried, because a mismatch on the right says something about every alignment ' +
              'in between. A naive scan would have tried every one of them.',
      )
      .panels(
        pat({ type: 'pointer', name: 'j', index: null }),
        txt({ type: 'pointer', name: 's', index: null }),
        // The overlay and its marks belong to the alignment that has just finished; leaving them
        // on the last one would suggest the search stopped there rather than ran out of text.
        txt({ type: 'highlightWindow', indices: [], style: 'compare' }),
        txt({ type: 'window', values: null, offset: 0 }),
      );
    t.auxiliary('rules', 'map', {
      'last index of each character': Object.entries(lastTable)
        .map(([c, i]) => `${c}:${i}`)
        .join(' '),
      matches: matches.length === 0 ? 'none' : matches.join(', '),
      'character comparisons': comparisons,
      'alignments tried': `${String(alignments)} of ${String(n - m + 1)}`,
      'alignments at': tried.join(', '),
    });
    return t.finish();
  },
});
