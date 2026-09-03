import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer, codePoints } from '@/engine/tracer';
import { cleanPattern, generatePatternInput, patternSchema, type PatternInput } from './input';

const source = `function naiveSearch(text: string, pattern: string): number[] {
  const matches: number[] = [];
  for (let s = 0; s + pattern.length <= text.length; s++) {
    let j = 0;
    while (j < pattern.length && text[s + j] === pattern[j]) j++;
    if (j === pattern.length) matches.push(s);
  }
  return matches;
}
`;

export const naiveSearch = defineAlgorithm({
  id: 'naive-pattern-matching',
  name: 'Naive pattern matching',
  category: 'string',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n + m)', worst: 'O(n·m)' }, space: 'O(1)' },
  tags: ['pattern-matching', 'brute-force', 'sliding-window'],
  source: { ts: source },
  inputSchema: patternSchema('abracadabra', 'abra'),
  generateInput: generatePatternInput,
  run(input: PatternInput) {
    const { text, pattern } = cleanPattern(input);
    const n = text.length;
    const m = pattern.length;
    const t = ArrayTracer.fromString(text.join(''));
    const pat = codePoints(pattern.join(''));
    const matches: number[] = [];
    if (n === 0) {
      t.line(8).say('The text is empty: nothing to search.').auxiliary('matches', 'array', matches);
      return t.finish();
    }
    t.line(2)
      .say(`Slide "${pattern.join('')}" along the text, one position at a time.`)
      .window(pat, 0);
    let dirty: 'compare' | 'error' | null = null;
    for (let s = 0; s + m <= n; s++) {
      if (dirty) t.highlightWindow([], dirty);
      t.window(pat, s);
      t.line(3)
        .say(`Shift s = ${s}: line the pattern up under text[${s}..${s + m - 1}].`)
        .pointer('s', s);
      let j = 0;
      while (j < m && text[s + j] === pattern[j]) {
        t.line(5)
          .say(`text[${s + j}] = '${text[s + j] ?? ''}' matches pattern[${j}].`)
          .compare(s + j, s + j);
        t.highlightWindow(
          Array.from({ length: j + 1 }, (_, k) => k),
          'compare',
        );
        dirty = 'compare';
        j++;
      }
      if (j === m) {
        matches.push(s);
        t.line(6)
          .say(`All ${m} characters matched: a match at ${s}.`)
          .highlightWindow(
            Array.from({ length: m }, (_, k) => k),
            'found',
          );
        t.highlight(
          matches.flatMap((x) => Array.from({ length: m }, (_, k) => x + k)),
          'found',
        );
        t.auxiliary('matches', 'array', matches);
      } else {
        t.line(5)
          .say(
            `text[${s + j}] = '${text[s + j] ?? ''}' ≠ pattern[${j}] = '${pattern[j] ?? ''}': mismatch after ${j} character${j === 1 ? '' : 's'}. Shift by one.`,
          )
          .highlightWindow([j], 'error');
        dirty = 'error';
      }
    }
    t.pointer('s', null);
    t.window(null, 0);
    t.line(8)
      .say(
        matches.length === 0
          ? `No occurrence of "${pattern.join('')}" in the text after ${Math.max(0, n - m + 1)} shifts.`
          : `${matches.length} match${matches.length === 1 ? '' : 'es'} at ${matches.join(', ')} after ${n - m + 1} shifts.`,
      )
      .auxiliary('matches', 'array', matches);
    return t.finish();
  },
});
