import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { createRng } from '@/engine/random';
import { P, polyHash } from './polynomial';

const source = `function frequencies(words: string[]): Map<string, number> {
  const count = new Map<string, number>();
  for (const w of words) {
    count.set(w, (count.get(w) ?? 0) + 1);
  }
  return count;
}
`;

export interface TextInput {
  text: string;
}

const M = 7;
const SENTENCES = [
  'the cat saw the dog and the dog saw the cat',
  'to be or not to be that is the question',
  'red fish blue fish one fish two fish',
  'round and round the garden like a teddy bear',
  'a rose is a rose is a rose',
];

const schema: InputSchema = {
  fields: [
    {
      kind: 'string',
      key: 'text',
      label: 'Text',
      maxLength: 80,
      default: 'the cat saw the dog and the dog saw the cat',
    },
  ],
};

/** Lower-cased words, letters only, at most 24. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 0)
    .slice(0, 24);
}

export const frequencyCount = defineAlgorithm({
  id: 'frequency-count',
  name: 'Word frequencies with a hash map',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(k)' },
  tags: ['hash-map', 'counting', 'application'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed) => ({
    text: SENTENCES[createRng(seed).int(0, SENTENCES.length - 1)] ?? SENTENCES[0] ?? '',
  }),
  run(input: TextInput) {
    const words = tokenize(input.text);
    const t = HashTracer.empty(M, 'chaining');
    t.line(2)
      .say(
        `count maps a word to how often it appeared; here it is a ${M}-bucket chained table keyed by the polynomial hash.`,
      )
      .note('init');
    for (const w of words) {
      const slot = polyHash(w, P, M);
      t.pointer('w', slot);
      const existing = t.bucket(slot).find((e) => e.key === w);
      if (!existing) {
        t.line(4).say(`"${w}" is new: count it once (bucket ${slot}).`).insert(slot, w, 1);
        t.highlightEntry([w], 'active');
      } else {
        const next = Number(existing.value) + 1;
        t.line(4)
          .say(`"${w}" seen again: ${String(existing.value)} → ${next}.`)
          .setValue(slot, w, next);
        t.highlightEntry([w], 'found');
      }
    }
    t.pointer('w', null);
    t.highlightEntry([], 'active');
    t.highlightEntry([], 'found');
    const counts = t.entries().map((e) => ({ word: e.entry.key, count: Number(e.entry.value) }));
    const top = counts.reduce<{ word: string; count: number } | null>(
      (best, c) => (best === null || c.count > best.count ? c : best),
      null,
    );
    t.line(6)
      .say(
        `${words.length} words, ${counts.length} distinct.${top ? ` Most frequent: "${top.word}" × ${top.count}.` : ''}`,
      )
      .auxiliary('result', 'map', {
        words: words.length,
        distinct: counts.length,
        top: top?.word ?? null,
      });
    return t.finish();
  },
});
