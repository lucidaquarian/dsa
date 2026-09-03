import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer, codePoints } from '@/engine/tracer';
import { cleanPattern, generatePatternInput, patternSchema, type PatternInput } from './input';

const source = `function rabinKarp(text: string, p: string, B = 256, M = 101): number[] {
  const m = p.length, matches: number[] = [];
  let hp = 0, ht = 0, high = 1;
  for (let i = 0; i < m - 1; i++) high = (high * B) % M;
  for (let i = 0; i < m; i++) { hp = (hp * B + p.charCodeAt(i)) % M; ht = (ht * B + text.charCodeAt(i)) % M; }
  for (let s = 0; s + m <= text.length; s++) {
    if (hp === ht && text.slice(s, s + m) === p) matches.push(s);
    if (s + m < text.length) ht = ((ht - text.charCodeAt(s) * high) * B + text.charCodeAt(s + m)) % M;
    if (ht < 0) ht += M;
  }
  return matches;
}
`;

export const B = 256;
export const MOD = 101;

export const rabinKarp = defineAlgorithm({
  id: 'rabin-karp',
  name: 'Rabin-Karp (rolling hash)',
  category: 'string',
  structure: 'array',
  complexity: { time: { best: 'O(n + m)', average: 'O(n + m)', worst: 'O(n·m)' }, space: 'O(1)' },
  tags: ['pattern-matching', 'rolling-hash', 'hashing', 'sliding-window'],
  source: { ts: source },
  inputSchema: patternSchema('abracadabra', 'abra'),
  generateInput: generatePatternInput,
  run(input: PatternInput) {
    const { text, pattern } = cleanPattern(input);
    const codes = codePoints(text.join(''));
    const pat = codePoints(pattern.join(''));
    const n = codes.length;
    const m = pat.length;
    const t = ArrayTracer.fromString(text.join(''));
    const matches: number[] = [];
    let hp = 0;
    let ht = 0;
    let high = 1;
    const show = () => {
      t.auxiliary('hash', 'map', { 'pattern hash': hp, 'window hash': ht, high });
    };
    for (let i = 0; i < m - 1; i++) high = (high * B) % MOD;
    t.line(4)
      .say(
        `B = ${B}, M = ${MOD}. high = B^(m−1) mod M = ${high} is the weight of the window's first character.`,
      )
      .window(pat, 0);
    show();
    if (n === 0 || n < m) {
      t.line(6)
        .say(
          n === 0
            ? 'The text is empty: the shift loop never runs.'
            : 'The text is shorter than the pattern: the shift loop never runs.',
        )
        .window(null, 0);
      t.line(11).say('No match.').auxiliary('matches', 'array', matches);
      return t.finish();
    }
    for (let i = 0; i < m; i++) {
      hp = (hp * B + (pat[i] ?? 0)) % MOD;
      ht = (ht * B + (codes[i] ?? 0)) % MOD;
      t.line(5).say(`Fold in character ${i}: pattern hash ${hp}, window hash ${ht}.`).compare(i, i);
      show();
    }
    t.highlightWindow([], 'found');
    for (let s = 0; s + m <= n; s++) {
      t.line(7).say(`Shift ${s}: pattern hash ${hp} vs window hash ${ht}.`).window(pat, s);
      t.pointer('s', s);
      t.highlightWindow([], 'compare');
      t.highlightWindow([], 'error');
      if (hp === ht) {
        let mismatch = -1;
        for (let j = 0; j < m; j++) {
          if (codes[s + j] !== pat[j]) {
            mismatch = j;
            break;
          }
        }
        if (mismatch < 0) {
          matches.push(s);
          t.line(7)
            .say(`Hashes agree and the characters agree: a match at ${s}.`)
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
          t.highlightWindow(
            Array.from({ length: mismatch }, (_, k) => k),
            'compare',
          );
          t.line(7)
            .say(`Hashes agree but character ${mismatch} differs: a spurious hit. Move on.`)
            .highlightWindow([mismatch], 'error');
        }
      } else {
        t.line(7)
          .say(`Different hashes, so the window cannot match. No character comparison needed.`)
          .note('skip');
      }
      if (s + m < n) {
        const out = codes[s] ?? 0;
        const inn = codes[s + m] ?? 0;
        ht = ((ht - out * high) * B + inn) % MOD;
        if (ht < 0) ht += MOD;
        t.line(8)
          .say(
            `Roll: drop '${text[s] ?? ''}' (× high), shift, add '${text[s + m] ?? ''}': window hash ${ht}.`,
          )
          .compare(s, s + m);
        show();
      }
    }
    t.pointer('s', null);
    t.window(null, 0);
    t.line(11)
      .say(
        matches.length === 0
          ? `No occurrence of "${pattern.join('')}"; each shift cost one hash comparison.`
          : `${matches.length} match${matches.length === 1 ? '' : 'es'} at ${matches.join(', ')}; characters were only compared when hashes agreed.`,
      )
      .auxiliary('matches', 'array', matches);
    return t.finish();
  },
});
