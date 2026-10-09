import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListInsertInput, listInsertSchema } from './input';
import type { ListInsertInput } from './types';

const source = `function insert(list: LinkedList, value: number, position: 'head' | 'tail' | 'index', index = 0): void {
  const node = new Node(value);
  if (position === 'head' || (position === 'index' && index === 0) || list.head === null) {
    node.next = list.head;
    list.head = node;
    if (list.tail === null) list.tail = node;
    return;
  }
  if (position === 'tail') {
    list.tail.next = node;
    list.tail = node;
    return;
  }
  let prev = list.head;
  for (let i = 1; i < index && prev.next !== null; i++) prev = prev.next;
  node.next = prev.next;
  prev.next = node;
  if (node.next === null) list.tail = node;
}
`;

export const listInsert = defineAlgorithm({
  id: 'linked-list-insert',
  name: 'Insert',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['singly-linked', 'mutation'],
  source: { ts: source },
  inputSchema: listInsertSchema,
  generateInput: (seed) => generateListInsertInput(seed),
  run(input: ListInsertInput) {
    const t = LinkedTracer.fromValues(input.values);
    const { value } = input;
    // Index 0 is the head case: the walk below starts at the head and so can never stop before
    // it. The displayed guard folds the same two cases together.
    const position = input.position === 'index' && input.index === 0 ? 'head' : input.position;
    const node = t.createNode(value);
    t.line(2)
      .say(`Create a new node holding ${value}. It is not linked to anything yet.`)
      .highlightNode([node], 'active');
    const head = t.at('head');
    if (position === 'head' || head === null) {
      t.line(3)
        .say(
          head === null
            ? 'The list is empty, so the new node becomes the head.'
            : input.position === 'index'
              ? 'Index 0 sits in front of every existing node, so this is the head case.'
              : 'Insert at the head.',
        )
        .note('head case');
      t.line(4)
        .say(
          head
            ? `Point the new node at the old head (${t.value(head)}).`
            : 'There is no old head; next stays null.',
        )
        .link(node, head);
      t.line(5).say('Move head to the new node.').pointer('head', node);
      if (t.at('tail') === null)
        t.line(6)
          .say('The list was empty, so the new node is also the tail.')
          .pointer('tail', node);
      t.line(7).say('Done.').highlightNode([node], 'sorted');
      return t.finish();
    }
    const tail = t.at('tail');
    if (position === 'tail' && tail !== null) {
      t.line(9).say('Insert at the tail.').note('tail case');
      t.line(10)
        .say(`Link the old tail (${t.value(tail)}) to the new node.`)
        .link(tail, node);
      t.line(11).say('Move tail to the new node.').pointer('tail', node);
      t.line(12).say('Done.').highlightNode([node], 'sorted');
      return t.finish();
    }
    let prev = head;
    t.line(14).say(`Walk to the node before index ${input.index}.`).pointer('prev', prev);
    for (let i = 1; i < input.index && t.nextOf(prev) !== null; i++) {
      const next = t.nextOf(prev);
      if (next === null) break;
      t.visit(prev);
      prev = next;
      t.line(15)
        .say(`i = ${i}: move prev forward to ${t.value(prev)}.`)
        .pointer('prev', prev);
    }
    const after = t.nextOf(prev);
    t.line(16)
      .say(
        after
          ? `Point the new node at ${t.value(after)}, the node after prev.`
          : 'prev is the last node, so the new node points at null.',
      )
      .link(node, after);
    t.line(17)
      .say(`Point prev (${t.value(prev)}) at the new node.`)
      .link(prev, node);
    if (after === null)
      t.line(18).say('The new node is now last, so it becomes the tail.').pointer('tail', node);
    t.pointer('prev', null);
    t.line(18).say('Done.').highlightNode([node], 'sorted');
    return t.finish();
  },
});
