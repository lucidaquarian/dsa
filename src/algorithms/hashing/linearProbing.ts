import { defineAlgorithm } from '@/engine/registry';
import { generateTableInput, tableSchema, type TableInput } from './ops';
import { openSource, runOpen, type ProbeScheme } from './openShared';

export const linearScheme: ProbeScheme = {
  probe: (key, i, m) => (key + i) % m,
  maxLoad: 0.7,
  probeLine: 'probe(key: number, i: number): number { return (key + i) % this.slots.length; }',
  describe: (key, m) => `Start at ${key} mod ${m} = ${key % m} and step by 1.`,
};

export const linearProbing = defineAlgorithm({
  id: 'hash-linear-probing',
  name: 'Open addressing: linear probing',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(1/(1−α))', worst: 'O(n)' }, space: 'O(m)' },
  tags: ['open-addressing', 'linear-probing', 'tombstones', 'clustering', 'rehash'],
  source: { ts: openSource(linearScheme) },
  inputSchema: tableSchema(
    7,
    'insert 12, insert 19, insert 26, insert 5, search 26, delete 19, search 26, insert 33, insert 40',
  ),
  generateInput: (seed) => generateTableInput(seed, [7, 8, 11]),
  run: (input: TableInput) => runOpen(input, linearScheme),
});
