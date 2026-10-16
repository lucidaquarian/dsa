import { createArraySnapshot } from '@/engine/reducers/array';
import { defineAlgorithm } from '@/engine/registry';
import { codePoints, CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { cleanPattern, generatePatternInput, patternSchema, type PatternInput } from './input';

const source = `function buildLps(p: string): number[] {
  const lps = new Array(p.length).fill(0);
  let len = 0;
  for (let i = 1; i < p.length; ) {
    if (p[i] === p[len]) lps[i++] = ++len;
    else if (len > 0) len = lps[len - 1];
    else lps[i++] = 0;
  }
  return lps;
}

function kmpSearch(text: string, p: string): number[] {
  const lps = buildLps(p), matches: number[] = [];
  for (let i = 0, j = 0; i < text.length; ) {
    if (text[i] === p[j]) { i++; j++; }
    if (j === p.length) { matches.push(i - j); j = lps[j - 1]; }
    else if (i < text.length && text[i] !== p[j]) j > 0 ? (j = lps[j - 1]) : i++;
  }
  return matches;
}
`;

const PAT = 'pattern';
const TXT = 'text';
const pat = (event: EventMap['array']): PanelEvent => ({ name: PAT, kind: 'array', event });
const txt = (event: EventMap['array']): PanelEvent => ({ name: TXT, kind: 'array', event });

/** Longest proper prefix that is also a suffix, for each prefix of the pattern. */
export function buildLps(p: readonly number[]): number[] {
  const lps = p.map(() => 0);
  let len = 0;
  for (let i = 1; i < p.length;) {
    if (p[i] === p[len]) lps[i++] = ++len;
    else if (len > 0) len = lps[len - 1] ?? 0;
    else lps[i++] = 0;
  }
  return lps;
}

export const kmp = defineAlgorithm({
  id: 'kmp',
  name: 'Knuth-Morris-Pratt',
  category: 'string',
  structure: 'composite',
  complexity: { time: { best: 'O(n + m)', average: 'O(n + m)', worst: 'O(n + m)' }, space: 'O(m)' },
  tags: ['pattern-matching', 'failure-table', 'lps', 'linear-time'],
  source: { ts: source },
  inputSchema: patternSchema('abababcabababd', 'ababd'),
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
          title: 'Pattern and its LPS table',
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
    const lps = p.map(() => 0);
    let len = 0;
    if (n === 0 || m === 0) {
      t.line(19).say('The text is empty: nothing to search.').auxiliary('matches', 'array', []);
      return t.finish();
    }
    t.line(2)
      .say(
        'lps[i] is the length of the longest proper prefix of pattern[0..i] that is also its suffix. lps[0] = 0.',
      )
      .panels(
        pat({ type: 'aux', values: [...lps] }),
        pat({ type: 'pointer', name: 'len', index: 0 }),
      );
    // The run has two halves and the scrubber names both: the table is built from the pattern
    // alone, then the text is scanned once. The notes stand on their own rather than riding the
    // steps they introduce, because a note is an emit and would take the line and the sentence
    // off the step that draws the change; the first also follows the opening step rather than
    // riding it, because a note on the very first step marks where the axis already starts.
    //
    // A one-character pattern has no first half: `for (let i = 1; i < m;)` runs no iterations,
    // so 'build lps' would name a stretch with nothing in it and sit two steps from 'scan text'.
    // Both notes are gated on that, not just the first, so the page goes deliberately plain
    // there rather than leaving a lone tick for the two-note rule to drop. It is reachable —
    // `cleanPattern` turns an empty pattern field into the first character of the text.
    const namePhases = m > 1;
    if (namePhases) t.phase('build lps');
    for (let i = 1; i < m;) {
      const ci = pattern[i] ?? '';
      const cl = pattern[len] ?? '';
      t.panels(
        pat({ type: 'pointer', name: 'i', index: i }),
        pat({ type: 'pointer', name: 'len', index: len }),
      );
      if (p[i] === p[len]) {
        len++;
        lps[i] = len;
        t.line(5)
          .say(`'${ci}' = '${cl}': the border grows to ${len}. lps[${i}] = ${len}.`)
          .panels(
            pat({ type: 'compare', indices: [i, len - 1] }),
            pat({ type: 'aux', values: [...lps] }),
          );
        i++;
      } else if (len > 0) {
        const fallback = lps[len - 1] ?? 0;
        t.line(6)
          .say(
            `'${ci}' ≠ '${cl}': fall back to the shorter border lps[${len - 1}] = ${fallback} without moving i.`,
          )
          .panels(pat({ type: 'compare', indices: [i, len] }));
        len = fallback;
      } else {
        lps[i] = 0;
        t.line(7)
          .say(`'${ci}' ≠ '${cl}' and no border to fall back to: lps[${i}] = 0.`)
          .panels(
            pat({ type: 'compare', indices: [i, 0] }),
            pat({ type: 'aux', values: [...lps] }),
          );
        i++;
      }
    }
    if (namePhases) t.phase('scan text');
    t.line(9)
      .say(`LPS table done: [${lps.join(', ')}]. Now scan the text.`)
      .panels(
        pat({ type: 'pointer', name: 'i', index: null }),
        pat({ type: 'pointer', name: 'len', index: null }),
        txt({ type: 'window', values: p, offset: 0 }),
      );
    const matches: number[] = [];
    let i = 0;
    let j = 0;
    while (i < n) {
      const ci = text[i] ?? '';
      t.panels(
        txt({ type: 'window', values: p, offset: i - j }),
        txt({ type: 'pointer', name: 'i', index: i }),
        pat({ type: 'pointer', name: 'j', index: j }),
      );
      if (codes[i] === p[j]) {
        i++;
        j++;
        t.line(15)
          .say(`text[${i - 1}] = '${ci}' matches pattern[${j - 1}]: advance both.`)
          .panels(
            txt({ type: 'compare', indices: [i - 1, i - 1] }),
            txt({
              type: 'highlightWindow',
              indices: Array.from({ length: j }, (_, k) => k),
              style: 'compare',
            }),
          );
      }
      if (j === m) {
        matches.push(i - j);
        const fallback = lps[j - 1] ?? 0;
        t.line(16)
          .say(
            `Whole pattern matched at ${i - j}. Reuse its border: j = lps[${j - 1}] = ${fallback}.`,
          )
          .panels(
            txt({
              type: 'highlightWindow',
              indices: Array.from({ length: m }, (_, k) => k),
              style: 'found',
            }),
            txt({
              type: 'highlight',
              indices: matches.flatMap((x) => Array.from({ length: m }, (_, k) => x + k)),
              style: 'found',
            }),
          );
        t.auxiliary('matches', 'array', matches);
        j = fallback;
        t.panels(
          txt({ type: 'highlightWindow', indices: [], style: 'compare' }),
          txt({ type: 'highlightWindow', indices: [], style: 'found' }),
        );
      } else if (i < n && codes[i] !== p[j]) {
        if (j > 0) {
          const fallback = lps[j - 1] ?? 0;
          t.line(17)
            .say(
              `text[${i}] = '${text[i] ?? ''}' ≠ pattern[${j}] = '${pattern[j] ?? ''}': slide the pattern so its border lines up, j = lps[${j - 1}] = ${fallback}. i stays.`,
            )
            .panels(txt({ type: 'highlightWindow', indices: [j], style: 'error' }));
          j = fallback;
          t.panels(
            txt({ type: 'highlightWindow', indices: [], style: 'compare' }),
            txt({ type: 'highlightWindow', indices: [], style: 'error' }),
          );
        } else {
          t.line(17)
            .say(`text[${i}] = '${text[i] ?? ''}' ≠ pattern[0]: nothing to reuse, move i.`)
            .panels(txt({ type: 'highlightWindow', indices: [0], style: 'error' }));
          i++;
          t.panels(txt({ type: 'highlightWindow', indices: [], style: 'error' }));
        }
      }
    }
    t.line(19)
      .say(
        matches.length === 0
          ? `No occurrence of "${pattern.join('')}". i never moved backwards: ${n} text characters, linear time.`
          : `${matches.length} match${matches.length === 1 ? '' : 'es'} at ${matches.join(', ')}. i never moved backwards: linear time.`,
      )
      .panels(
        txt({ type: 'window', values: null, offset: 0 }),
        txt({ type: 'pointer', name: 'i', index: null }),
        pat({ type: 'pointer', name: 'j', index: null }),
      );
    t.auxiliary('matches', 'array', matches);
    return t.finish();
  },
});
