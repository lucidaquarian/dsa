import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListValueInput, listValueSchema } from './input';
import type { ListValueInput } from './types';

const source = `function remove(list: LinkedList, value: number): boolean {
  let prev: Node | null = null;
  let cur = list.head;
  while (cur !== null && cur.value !== value) {
    prev = cur;
    cur = cur.next;
  }
  if (cur === null) return false;
  if (prev === null) list.head = cur.next;
  else prev.next = cur.next;
  if (list.tail === cur) list.tail = prev;
  return true;
}
`;

export const listRemove = defineAlgorithm({
  id: 'linked-list-delete',
  name: 'Delete',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['singly-linked', 'mutation'],
  source: { ts: source },
  inputSchema: listValueSchema,
  generateInput: (seed) => generateListValueInput(seed),
  run(input: ListValueInput) {
    const t = LinkedTracer.fromValues(input.values);
    const { value } = input;
    let prev: string | null = null;
    let cur = t.at('head');
    t.line(2).say(`Delete the first node holding ${value}. prev starts as null.`).note('start');
    t.line(3).pointer('cur', cur);
    while (cur !== null) {
      t.line(4)
        .say(`Is ${t.value(cur)} the value to delete?`)
        .highlightNode([cur], 'compare');
      if (t.value(cur) === value) break;
      t.visit(cur);
      prev = cur;
      t.line(5).say('No. Remember this node as prev.').pointer('prev', prev);
      cur = t.nextOf(cur);
      t.line(6)
        .say(cur ? 'Advance cur.' : 'cur.next is null; reached the end.')
        .pointer('cur', cur);
    }
    if (cur === null) {
      t.line(8)
        .say(`${value} is not in the list. Nothing to delete.`)
        .highlightNode(t.chain(), 'error');
      return t.finish();
    }
    t.line(4).say(`Found ${value}. Unlink it.`).highlightNode([cur], 'swap');
    const after = t.nextOf(cur);
    if (prev === null) {
      t.line(9)
        .say(
          after
            ? `It is the head, so head moves to ${t.value(after)}.`
            : 'It is the only node, so head becomes null.',
        )
        .pointer('head', after);
    } else {
      t.line(10)
        .say(
          after
            ? `Point prev (${t.value(prev)}) past it to ${t.value(after)}.`
            : `prev (${t.value(prev)}) becomes the last node.`,
        )
        .link(prev, after);
    }
    if (t.at('tail') === cur)
      t.line(11).say('It was the tail, so tail moves back to prev.').pointer('tail', prev);
    t.pointer('cur', null);
    t.pointer('prev', null);
    t.line(12).say('Remove the node and finish.').deleteNode(cur);
    return t.finish();
  },
});
