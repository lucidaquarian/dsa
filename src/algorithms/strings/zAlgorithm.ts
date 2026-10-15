import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { cleanPattern, generatePatternInput, patternSchema, type PatternInput } from './input';
import { separatorFor } from './textInput';

const source = `function zArray(s: string): number[] {
  const z = new Array(s.length).fill(0);
  let l = 0, r = 0;                              // [l, r]: the rightmost prefix match so far
  for (let i = 1; i < s.length; i++) {
    if (i < r) z[i] = Math.min(r - i, z[i - l]); // the mirror already knows this much
    while (i + z[i] < s.length && s[z[i]] === s[i + z[i]]) z[i]++;
    if (i + z[i] > r) { l = i; r = i + z[i]; }   // a box reaching further right
  }
  return z;
}

function zSearch(text: string, p: string): number[] {
  const z = zArray(p + '#' + text);              // # is in neither, so no match crosses it
  const out = [];
  for (let i = p.length + 1; i < z.length; i++) {
    if (z[i] === p.length) out.push(i - p.length - 1);
  }
  return out;
}
`;

/**
 * Character comparisons the naive scan costs: it tries the n - m + 1 shifts that fit, and each one
 * stops at its first mismatch. Counted by running it rather than multiplied out, so the figure the
 * page puts beside its own exact count is an exact count too.
 */
function naiveComparisons(text: readonly string[], pattern: readonly string[]): number {
  let count = 0;
  for (let s = 0; s + pattern.length <= text.length; s++) {
    for (let j = 0; j < pattern.length; j++) {
      count++;
      if (text[s + j] !== pattern[j]) break;
    }
  }
  return count;
}

export const zAlgorithm = defineAlgorithm({
  id: 'z-algorithm',
  name: 'Z-algorithm',
  category: 'string',
  structure: 'array',
  complexity: {
    time: { best: 'O(n + m)', average: 'O(n + m)', worst: 'O(n + m)' },
    space: 'O(n + m)',
  },
  tags: ['pattern-matching', 'z-array', 'prefix-function', 'linear-time'],
  source: { ts: source },
  inputSchema: patternSchema('aabxaabxcaabxaabxay', 'aabxaabx'),
  generateInput: generatePatternInput,
  run(input: PatternInput) {
    const { text, pattern } = cleanPattern(input);
    const m = pattern.length;
    // The separator only has to be absent from both strings; which character it is does not
    // matter, so the page picks one the input has not used rather than insisting on '#'.
    const sep = separatorFor(text.join(''), pattern.join(''));
    const chars = [...pattern, sep, ...text];
    const s = chars.join('');
    const n = chars.length;

    const t = ArrayTracer.fromString(s);
    const z = chars.map(() => 0);

    t.line(2)
      .say(
        `z[i] is the length of the longest prefix of the whole string that starts again at i. ` +
          `The string here is the pattern, then '${sep}', then the text — so a position with ` +
          `z[i] = ${String(m)} is a place the pattern occurs, and the separator stops any match ` +
          'from running off the pattern into the text.',
      )
      .aux([...z]);
    t.highlight(
      Array.from({ length: m }, (_, i) => i),
      'visited',
    );

    let l = 0;
    let r = 0;
    let comparisons = 0;

    for (let i = 1; i < n; i++) {
      t.line(4)
        .say(`Position ${String(i)}: how long a prefix starts here?`)
        .pointer('i', i);

      if (i < r) {
        const mirror = i - l;
        const copied = Math.min(r - i, z[mirror] ?? 0);
        z[i] = copied;
        t.line(5)
          .say(
            `${String(i)} is inside the box [${String(l)}, ${String(r - 1)}], which is a copy of ` +
              `the string's own prefix. So position ${String(i)} looks like position ` +
              `${String(mirror)}, where the answer was ${String(z[mirror] ?? 0)} — take that, but ` +
              `no further than the box's edge: z[${String(i)}] starts at ${String(copied)} with ` +
              'no character read at all.',
          )
          .range('box', l, r - 1);
        t.aux([...z]);
      } else {
        t.line(4)
          .say(
            `${String(i)} is past the right edge of the last box, so there is nothing to reuse: ` +
              'this position starts from zero.',
          )
          .pointer('mirror', null);
      }

      let grew = 0;
      while (i + (z[i] ?? 0) < n && chars[z[i] ?? 0] === chars[i + (z[i] ?? 0)]) {
        comparisons++;
        grew++;
        z[i] = (z[i] ?? 0) + 1;
      }
      // The loop also ends by running out of string, and that exit reads no character at all:
      // only a mismatch inside the bounds costs the one extra comparison.
      if (i + (z[i] ?? 0) < n) comparisons++;

      if (grew > 0) {
        t.line(6)
          .say(
            `Comparing forwards from there: ${String(grew)} more ${grew === 1 ? 'character matches' : 'characters match'}, ` +
              `so z[${String(i)}] = ${String(z[i] ?? 0)}.`,
          )
          .aux([...z]);
        t.compare(z[i] ?? 0, i + (z[i] ?? 0) < n ? i + (z[i] ?? 0) : n - 1);
      } else if (i + (z[i] ?? 0) >= n) {
        // The other way the loop at line 6 can end: its `i + z[i] < s.length` half failed, so no
        // character was read and the amortisation lesson below has nothing to count.
        t.line(6)
          .say(
            'There is no next character to try: the box runs to the last character of the ' +
              `string, so z[${String(i)}] stops at ${String(z[i] ?? 0)} — all of what is left ` +
              'from here, which the box already guarantees is a copy of the prefix. Not one ' +
              'comparison was made.',
          )
          .aux([...z]);
      } else {
        t.line(6)
          .say(
            `The next character does not extend it, so z[${String(i)}] stays at ` +
              `${String(z[i] ?? 0)}. Every comparison here either extends a box or ends one, ` +
              'which is why the whole scan is linear rather than quadratic.',
          )
          .aux([...z]);
      }

      if (i + (z[i] ?? 0) > r) {
        l = i;
        r = i + (z[i] ?? 0);
        if (r - 1 >= l) {
          t.line(7)
            .say(
              `That reaches further right than before, so the box becomes [${String(l)}, ` +
                `${String(r - 1)}] and later positions can mirror into it.`,
            )
            .range('box', l, r - 1);
        }
      }
    }

    const matches: number[] = [];
    for (let i = m + 1; i < n; i++) if (z[i] === m) matches.push(i - m - 1);

    t.line(16)
      .say(
        matches.length === 0
          ? `No position reached z[i] = ${String(m)}, so the pattern does not occur in the text.`
          : `The positions where z[i] = ${String(m)} are whole copies of the pattern: text index ` +
              `${matches.join(', ')}. Nothing needed a second pass — the same array that describes ` +
              'the string against itself answers the search.',
      )
      .highlight(
        matches.map((start) => start + m + 1),
        'found',
      );
    t.pointer('i', null);
    t.auxiliary('search', 'map', {
      pattern: pattern.join(''),
      separator: sep,
      matches: matches.length === 0 ? 'none' : matches.join(', '),
      'character comparisons': comparisons,
      'a naive scan would take': naiveComparisons(text, pattern),
    });
    return t.finish();
  },
});
