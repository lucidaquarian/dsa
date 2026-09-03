import { defineAlgorithm } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { generateWords, parseWords, wordsSchema, type WordsInput } from './input';
import { chainStats, markCollisions } from './shared';

const source = `function polyHash(s: string, p: number, m: number): number {
  let h = 0;
  for (const ch of s) {
    h = (h * p + ch.charCodeAt(0)) % m;
  }
  return h;
}

function build(words: string[], p: number, m: number): string[][] {
  const table: string[][] = Array.from({ length: m }, () => []);
  for (const w of words) table[polyHash(w, p, m)].push(w);
  return table;
}
`;

export const P = 31;

export function polyHash(s: string, p: number, m: number): number {
  let h = 0;
  for (const ch of s) h = (h * p + (ch.codePointAt(0) ?? 0)) % m;
  return h;
}

export const hashPolynomial = defineAlgorithm({
  id: 'hash-polynomial',
  name: 'Hash function: polynomial string hash',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(L)', average: 'O(L)', worst: 'O(L)' }, space: 'O(m)' },
  tags: ['hash-function', 'strings', 'horner', 'chaining'],
  source: { ts: source },
  inputSchema: wordsSchema,
  generateInput: generateWords,
  run(input: WordsInput) {
    const words = parseWords(input.words);
    const m = Math.max(2, Math.min(13, Math.floor(input.m)));
    const t = HashTracer.empty(m, 'chaining');
    t.line(10)
      .say(`An empty table with m = ${m} buckets; p = ${P}, a small prime above the alphabet size.`)
      .auxiliary('stats', 'map', chainStats(t));
    for (const w of words) {
      let h = 0;
      t.line(2).say(`Hash "${w}": start with h = 0.`).auxiliary('h', 'map', { word: w, h: 0 });
      for (const ch of w) {
        const code = ch.codePointAt(0) ?? 0;
        const next = (h * P + code) % m;
        t.line(4)
          .say(`'${ch}' = ${code}: h = (${h} × ${P} + ${code}) mod ${m} = ${next}.`)
          .auxiliary('h', 'map', { word: w, char: ch, code, h: next });
        h = next;
      }
      t.line(6).say(`polyHash("${w}") = ${h}.`).pointer('h', h);
      t.highlightSlot([h], 'active');
      const before = t.bucket(h).length;
      t.line(11)
        .say(
          before === 0
            ? `Bucket ${h} is empty: place "${w}".`
            : `Bucket ${h} already holds ${t
                .bucket(h)
                .map((e) => e.key)
                .join(', ')}: a collision. Chain "${w}" after it.`,
        )
        .insert(h, w, null);
      t.auxiliary('stats', 'map', chainStats(t));
    }
    t.pointer('h', null);
    t.highlightSlot([], 'active');
    markCollisions(t);
    const stats = chainStats(t);
    t.line(12)
      .say(
        `${words.length} words in ${m} buckets: load factor ${stats.load}, ${stats.collisions} collision${stats.collisions === 1 ? '' : 's'}, longest chain ${stats.longest}. Horner's rule keeps every intermediate value below m.`,
      )
      .auxiliary('stats', 'map', stats);
    return t.finish();
  },
});
