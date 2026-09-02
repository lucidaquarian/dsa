import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSearchInput, searchInputSchema } from './input';
import type { SearchInput } from './types';

const source = `function linearSearch(a: number[], target: number): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] === target) return i;
  }
  return -1;
}
`;

export const linearSearch = defineAlgorithm({
  id: 'linear-search',
  name: 'Linear search',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['sequential', 'unsorted-ok'],
  source: { ts: source },
  inputSchema: searchInputSchema(false),
  generateInput: (seed) => generateSearchInput(seed, false),
  run(input: SearchInput) {
    const t = ArrayTracer.fromValues(input.values);
    const { target } = input;
    const n = t.size();
    for (let i = 0; i < n; i++) {
      t.line(2).pointer('i', i);
      const v = t.get(i);
      t.line(3).say(`Is ${v} equal to ${target}?`).highlight([i], 'compare');
      if (v === target) {
        t.line(3).say(`Yes. ${target} is at index ${i}.`).highlight([i], 'found');
        t.pointer('i', null);
        return t.finish();
      }
      t.line(3).say(`No. Move on.`).highlight([i], 'visited');
    }
    t.pointer('i', null);
    t.line(5)
      .say(`Checked every value; ${target} is not in the array.`)
      .highlight(
        Array.from({ length: n }, (_, k) => k),
        'error',
      );
    return t.finish();
  },
});
