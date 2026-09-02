import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListInput, listSchema } from './input';
import type { ListInput } from './types';

const source = `function reverse(list: LinkedList): void {
  let prev: Node | null = null;
  let cur = list.head;
  list.tail = cur;
  while (cur !== null) {
    const next = cur.next;
    cur.next = prev;
    prev = cur;
    cur = next;
  }
  list.head = prev;
}
`;

export const listReverse = defineAlgorithm({
  id: 'linked-list-reverse',
  name: 'Reverse',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['singly-linked', 'mutation', 'three-pointers'],
  source: { ts: source },
  inputSchema: listSchema,
  generateInput: (seed) => generateListInput(seed),
  run(input: ListInput) {
    const t = LinkedTracer.fromValues(input.values);
    // Keep nodes where they are so only the arrows change.
    t.layout(t.chain());
    let prev: string | null = null;
    let cur = t.at('head');
    t.line(2).say('prev starts as null; it will become the new head.').note('start');
    t.line(3)
      .say(cur ? `cur starts at the head (${t.value(cur)}).` : 'The list is empty.')
      .pointer('cur', cur);
    if (cur !== null) t.line(4).say('The old head will be the new tail.').pointer('tail', cur);
    while (cur !== null) {
      const next = t.nextOf(cur);
      t.line(6)
        .say(
          next
            ? `Remember next (${t.value(next)}) before changing cur.next.`
            : 'cur is the last node; next is null.',
        )
        .pointer('next', next);
      t.line(7)
        .say(
          prev
            ? `Point cur (${t.value(cur)}) back at prev (${t.value(prev)}).`
            : `Point cur (${t.value(cur)}) at null; it will be the tail.`,
        )
        .link(cur, prev);
      t.visit(cur);
      prev = cur;
      t.line(8).say('Advance prev to cur.').pointer('prev', prev);
      cur = next;
      t.line(9)
        .say(cur ? 'Advance cur to next.' : 'cur becomes null; every link is flipped.')
        .pointer('cur', cur);
    }
    t.pointer('next', null);
    t.line(11)
      .say(prev ? `head moves to prev (${t.value(prev)}). Done.` : 'Nothing to reverse.')
      .pointer('head', prev);
    t.pointer('prev', null);
    t.layout(null);
    return t.finish();
  },
});
