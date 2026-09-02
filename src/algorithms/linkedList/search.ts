import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListValueInput, listValueSchema } from './input';
import type { ListValueInput } from './types';

const source = `function search(head: Node | null, target: number): number {
  let index = 0;
  let cur = head;
  while (cur !== null) {
    if (cur.value === target) return index;
    cur = cur.next;
    index++;
  }
  return -1;
}
`;

export const listSearch = defineAlgorithm({
  id: 'linked-list-search',
  name: 'Search',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['singly-linked', 'sequential'],
  source: { ts: source },
  inputSchema: listValueSchema,
  generateInput: (seed) => generateListValueInput(seed),
  run(input: ListValueInput) {
    const t = LinkedTracer.fromValues(input.values);
    const target = input.value;
    let index = 0;
    t.line(2)
      .say(`Look for ${target}, counting positions from 0.`)
      .auxiliary('index', 'map', { index });
    let cur = t.at('head');
    t.line(3).pointer('cur', cur);
    while (cur !== null) {
      t.line(5)
        .say(`Is ${t.value(cur)} equal to ${target}?`)
        .highlightNode([cur], 'compare');
      if (t.value(cur) === target) {
        t.line(5).say(`Yes. ${target} is at index ${index}.`).highlightNode([cur], 'found');
        return t.finish();
      }
      t.visit(cur);
      cur = t.nextOf(cur);
      t.line(6)
        .say(cur ? 'No. Move to the next node.' : 'No, and there is no next node.')
        .pointer('cur', cur);
      index++;
      t.line(7).auxiliary('index', 'map', { index });
    }
    t.line(9)
      .say(`Reached the end; ${target} is not in the list.`)
      .highlightNode(t.chain(), 'error');
    return t.finish();
  },
});
