import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { HashTracer } from '@/engine/tracer';
import { createRng } from '@/engine/random';
import { parseWords } from './input';
import { P, polyHash } from './polynomial';

const source = `function groupAnagrams(words: string[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const w of words) {
    const key = [...w].sort().join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(w);
  }
  return [...groups.values()];
}
`;

export interface WordListInput {
  words: string;
}

const M = 7;
const SETS = [
  ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'],
  ['listen', 'silent', 'enlist', 'google', 'inlets', 'banana'],
  ['stop', 'pots', 'tops', 'opts', 'post', 'spot', 'dog'],
  ['evil', 'vile', 'live', 'veil', 'lime', 'mile'],
  ['rat', 'tar', 'art', 'star', 'tars', 'rats', 'arts'],
];

const schema: InputSchema = {
  fields: [
    {
      kind: 'string',
      key: 'words',
      label: 'Words (comma separated)',
      maxLength: 80,
      default: 'eat, tea, tan, ate, nat, bat',
    },
  ],
};

export const anagramGroups = defineAlgorithm({
  id: 'anagram-groups',
  name: 'Group anagrams with a hash map',
  category: 'hashing',
  structure: 'hash',
  complexity: {
    time: { best: 'O(n·k log k)', average: 'O(n·k log k)', worst: 'O(n·k log k)' },
    space: 'O(n·k)',
  },
  tags: ['hash-map', 'canonical-key', 'grouping', 'application'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed) => {
    const rng = createRng(seed);
    const set = SETS[rng.int(0, SETS.length - 1)] ?? [];
    return { words: rng.shuffle(set).join(', ') };
  },
  run(input: WordListInput) {
    const words = parseWords(input.words, false);
    const t = HashTracer.empty(M, 'chaining');
    t.line(2)
      .say(
        `groups maps a canonical key to its words; here it is a ${M}-bucket chained table keyed by the polynomial hash of the key.`,
      )
      .note('init');
    for (const w of words) {
      const key = Array.from(w).sort().join('');
      const slot = polyHash(key, P, M);
      t.line(4)
        .say(`"${w}" sorted is "${key}"; anagrams share it. Bucket ${slot}.`)
        .pointer('key', slot);
      t.auxiliary('key', 'map', { word: w, key, bucket: slot });
      const existing = t.bucket(slot).find((e) => e.key === key);
      if (!existing) {
        t.line(5).say(`No group for "${key}" yet: start an empty one.`).insert(slot, key, '');
        t.line(6).say(`Add "${w}" to it.`).setValue(slot, key, w);
        t.highlightEntry([key], 'active');
      } else {
        const list = `${String(existing.value)}, ${w}`;
        t.line(6).say(`"${key}" already has a group: add "${w}".`).setValue(slot, key, list);
        t.highlightEntry([key], 'found');
      }
    }
    t.pointer('key', null);
    t.highlightEntry([], 'active');
    t.highlightEntry([], 'found');
    const groups = t.entries().map((e) => String(e.entry.value).split(', '));
    t.line(8)
      .say(
        `${words.length} words form ${groups.length} group${groups.length === 1 ? '' : 's'}: ${groups.map((g) => `[${g.join(', ')}]`).join(' ')}.`,
      )
      .auxiliary('result', 'map', { groups: groups.length });
    return t.finish();
  },
});
