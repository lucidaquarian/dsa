import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListInput, listSchema } from './input';
import type { ListInput } from './types';

const source = `function traverse(head: Node | null): number[] {
  const out: number[] = [];
  let cur = head;
  while (cur !== null) {
    out.push(cur.value);
    cur = cur.next;
  }
  return out;
}
`;

export const listTraverse = defineAlgorithm({
  id: 'linked-list-traverse',
  name: 'Traverse',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['singly-linked', 'iteration'],
  source: { ts: source },
  inputSchema: listSchema,
  generateInput: (seed) => generateListInput(seed),
  run(input: ListInput) {
    const t = LinkedTracer.fromValues(input.values);
    const out: number[] = [];
    t.line(2).say('Start with an empty output list.').auxiliary('out', 'array', out.slice());
    let cur = t.at('head');
    t.line(3)
      .say(cur ? `cur starts at the head (${t.value(cur)}).` : 'The list is empty, so cur is null.')
      .pointer('cur', cur);
    while (cur !== null) {
      t.line(4).say(`cur is not null, so keep going.`).highlightNode([cur], 'compare');
      out.push(Number(t.value(cur)));
      t.line(5)
        .say(`Record ${t.value(cur)}.`)
        .visit(cur);
      t.auxiliary('out', 'array', out.slice());
      cur = t.nextOf(cur);
      t.line(6)
        .say(
          cur
            ? `Move cur to the next node (${t.value(cur)}).`
            : 'cur.next is null; we reached the end.',
        )
        .pointer('cur', cur);
    }
    t.line(8)
      .say(`Done. Visited ${out.length} node${out.length === 1 ? '' : 's'}: ${out.join(', ')}.`)
      .highlightNode(t.chain(), 'sorted');
    return t.finish();
  },
});
