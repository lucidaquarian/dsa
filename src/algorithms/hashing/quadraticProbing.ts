import { defineAlgorithm } from '@/engine/registry';
import { generateTableInput, tableSchema, type TableInput } from './ops';
import { openSource, runOpen, type ProbeScheme } from './openShared';

export const quadraticScheme: ProbeScheme = {
  probe: (key, i, m) => (key + i * i) % m,
  maxLoad: 0.5,
  probeLine: 'probe(key: number, i: number): number { return (key + i * i) % this.slots.length; }',
  describe: (key, m) => `Start at ${key} mod ${m} = ${key % m} and step by 1, 4, 9, …`,
};

export const quadraticProbing = defineAlgorithm({
  id: 'hash-quadratic-probing',
  name: 'Open addressing: quadratic probing',
  category: 'hashing',
  structure: 'hash',
  complexity: { time: { best: 'O(1)', average: 'O(1/(1−α))', worst: 'O(n)' }, space: 'O(m)' },
  tags: ['open-addressing', 'quadratic-probing', 'tombstones', 'rehash'],
  source: { ts: openSource(quadraticScheme) },
  inputSchema: tableSchema(
    11,
    'insert 12, insert 23, insert 34, insert 45, search 34, delete 23, search 45, insert 56',
  ),
  generateInput: (seed) => generateTableInput(seed, [11, 13]),
  run: (input: TableInput) => runOpen(input, quadraticScheme),
});
