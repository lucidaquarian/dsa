import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generatePalindromeInput, separatorFor, textSchema, type TextInput } from './textInput';

const source = `function manacher(text: string): string {
  const s = '#' + [...text].join('#') + '#';      // odd length: every centre is a character
  const p = new Array(s.length).fill(0);
  let centre = 0, right = 0;
  for (let i = 0; i < s.length; i++) {
    if (i < right) p[i] = Math.min(right - i, p[2 * centre - i]);  // the mirror knows this much
    let a = i - p[i] - 1, b = i + p[i] + 1;
    while (a >= 0 && b < s.length && s[a] === s[b]) { p[i]++; a--; b++; }
    if (i + p[i] > right) { centre = i; right = i + p[i]; }
  }
  const best = p.indexOf(Math.max(...p));
  return text.slice((best - p[best]) / 2, (best + p[best]) / 2);
}
`;

/** Character comparisons made by expanding around every centre — the method this one replaces. */
export function naiveExpansions(text: readonly string[]): number {
  let count = 0;
  for (let centre = 0; centre < text.length; centre++) {
    for (const [from, to] of [
      [centre, centre],
      [centre, centre + 1],
    ]) {
      let i = from ?? 0;
      let j = to ?? 0;
      while (i >= 0 && j < text.length && text[i] === text[j]) {
        count++;
        i--;
        j++;
      }
      count++;
    }
  }
  return count;
}

export const manacher = defineAlgorithm({
  id: 'manacher',
  name: "Manacher's algorithm",
  category: 'string',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['palindrome', 'linear-time', 'mirror', 'longest-substring'],
  source: { ts: source },
  inputSchema: textSchema('abaxabaxabb', 16),
  generateInput: (seed) => generatePalindromeInput(seed, 16),
  run(input: TextInput) {
    const text = Array.from(input.text).slice(0, 16);
    if (text.length === 0) {
      const empty = ArrayTracer.fromString('#');
      empty.line(2).say('The text is empty: there is no palindrome to find.').aux([0]);
      empty.auxiliary('result', 'map', { 'longest palindrome': 'none' });
      return empty.finish();
    }

    // Separators between every pair of characters give the string an odd length, so an even-length
    // palindrome like "abba" gets a centre of its own and only one case has to be handled.
    const gap = separatorFor(text.join(''));
    const chars = [gap, ...text.flatMap((c) => [c, gap])];
    const n = chars.length;

    const t = ArrayTracer.fromString(chars.join(''));
    const p = chars.map(() => 0);

    t.line(2)
      .say(
        `Separators are woven between the characters, so the string has odd length and every ` +
          `palindrome — "abba" as much as "aba" — has a single character at its centre. p[i] ` +
          'will hold how far the palindrome centred at i reaches, and that number is also the ' +
          'length of the palindrome back in the original text.',
      )
      .aux([...p]);

    let centre = 0;
    let right = 0;
    let expansions = 0;

    for (let i = 0; i < n; i++) {
      if (i < right) {
        const mirror = 2 * centre - i;
        const bounded = Math.min(right - i, p[mirror] ?? 0);
        p[i] = bounded;
        t.line(6)
          .say(
            `Position ${String(i)} sits inside the palindrome centred at ${String(centre)}, which ` +
              `reaches to ${String(right)}. Everything inside is mirrored, so position ` +
              `${String(i)} looks like position ${String(mirror)} — start from ` +
              `${String(bounded)}${
                (p[mirror] ?? 0) > right - i
                  ? ', clipped at the edge of the big palindrome, because past the edge there is no guarantee'
                  : ' without comparing anything'
              }.`,
          )
          .range('reach', centre - (p[centre] ?? 0), centre + (p[centre] ?? 0));
        t.aux([...p]);
        t.pointer('mirror', mirror);
      } else {
        t.line(5)
          .say(
            `Position ${String(i)} is outside any palindrome found so far, so there is nothing to ` +
              'mirror: it starts from zero.',
          )
          .pointer('mirror', null);
      }
      t.pointer('i', i);

      let a = i - (p[i] ?? 0) - 1;
      let b = i + (p[i] ?? 0) + 1;
      let grew = 0;
      while (a >= 0 && b < n && chars[a] === chars[b]) {
        expansions++;
        grew++;
        p[i] = (p[i] ?? 0) + 1;
        a--;
        b++;
      }
      expansions++;

      t.line(8)
        .say(
          grew === 0
            ? `It does not grow: p[${String(i)}] stays at ${String(p[i] ?? 0)}.`
            : `Growing outwards, ${plural(grew, 'more pair', 'more pairs')} of characters match, ` +
                `so p[${String(i)}] = ${String(p[i] ?? 0)}. Every one of those comparisons pushed ` +
                'the right edge further along, and the edge never goes back — which is the whole ' +
                'reason the total work is linear.',
        )
        .aux([...p]);
      if ((p[i] ?? 0) > 0) t.range('reach', i - (p[i] ?? 0), i + (p[i] ?? 0));

      if (i + (p[i] ?? 0) > right) {
        centre = i;
        right = i + (p[i] ?? 0);
      }
    }

    let best = 0;
    for (let i = 1; i < n; i++) if ((p[i] ?? 0) > (p[best] ?? 0)) best = i;
    const radius = p[best] ?? 0;
    const answerChars = text.slice((best - radius) / 2, (best + radius) / 2);
    const answer = answerChars.join('');
    const naive = naiveExpansions(text);

    t.line(12)
      .say(
        `The largest reach is ${String(radius)}, at position ${String(best)} — which is ` +
          `"${answer}" in the original text. Finding it took ${plural(expansions, 'comparison')}; ` +
          `expanding around every centre would have taken ${String(naive)}. Both find the same ` +
          'answer, and on a string of a few characters the difference is small — it is the ' +
          'growth that differs, one linear and one quadratic.',
      )
      .highlight(
        Array.from({ length: radius * 2 + 1 }, (_, k) => best - radius + k),
        'found',
      );
    t.pointer('i', null);
    t.auxiliary('result', 'map', {
      'longest palindrome': answer,
      // The characters of the answer, not its UTF-16 units: `text` is built with `Array.from`,
      // so the radius printed in the same breath is a code-point count, and `String#length`
      // made the panel state a length the same panel contradicted — '😀' of length 2 beside a
      // largest reach of 1.
      'its length': answerChars.length,
      'character comparisons': expansions,
      'expanding around every centre': naive,
    });
    return t.finish();
  },
});
