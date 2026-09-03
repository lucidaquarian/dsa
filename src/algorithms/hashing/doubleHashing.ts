import { defineAlgorithm } from '@/engine/registry';
import { generateTableInput, tableSchema, type TableInput } from './ops';
import { openSource, runOpen, type ProbeScheme } from './openShared';

export const step2 = (key: number, m: number): number => 1 + (key % Math.max(1, m - 1));

export const doubleScheme: ProbeScheme = {
  probe: (key, i, m) => (key + i * step2(key, m)) % m,
  maxLoad: 0.7,
  probeLine:
    'probe(key: number, i: number): number { const m = this.slots.length; return (key + i * (1 + (key % (m - 1)))) % m; }',
  describe: (key, m) =>
    `Start at ${key} mod ${m} = ${key % m} and step by 1 + (${key} mod ${m - 1}) = ${step2(key, m)}.`,
};

export const doubleHashing = defineAlgorithm({
  id: 'hash-double-hashing',
  name: 'Open addressing: double hashing',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(1/(1−α))', worst: 'O(n)' }, space: 'O(m)' },
  tags: ['open-addressing', 'double-hashing', 'tombstones', 'rehash'],
  source: { ts: openSource(doubleScheme) },
  inputSchema: tableSchema(
    7,
    'insert 12, insert 19, insert 26, insert 5, search 26, delete 19, search 26, insert 33, insert 40',
  ),
  generateInput: (seed) => generateTableInput(seed, [7, 11, 13]),
  run: (input: TableInput) => runOpen(input, doubleScheme),
});
