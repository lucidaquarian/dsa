import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListIndexInput, listIndexSchema } from './input';
import type { ListIndexInput } from './types';

const source = `function deleteNode(list: DoublyList, node: Node): void {
  // node is already in hand; nothing is searched for
  if (node.prev !== null) node.prev.next = node.next;
  else list.head = node.next;                 // it was the head
  if (node.next !== null) node.next.prev = node.prev;
  else list.tail = node.prev;                 // it was the tail
}

function walkBackwards(list: DoublyList): void {
  for (let n = list.tail; n !== null; n = n.prev) visit(n);
}
`;

export const listDoubly = defineAlgorithm({
  id: 'linked-list-doubly',
  name: 'Doubly linked list',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(n)' },
  tags: ['doubly-linked', 'mutation', 'constant-time-delete'],
  source: { ts: source },
  inputSchema: listIndexSchema,
  generateInput: (seed) => generateListIndexInput(seed),
  run(input: ListIndexInput) {
    /**
     * `doubly` is a property of the whole list rather than of any one event, so it is set on the
     * starting snapshot. The renderer then draws a return arrow beside every forward one.
     */
    const t = new LinkedTracer(createLinkedSnapshot(input.values, { doubly: true }));
    const chain = t.chain();
    const n = chain.length;
    const at = Math.min(Math.max(input.index, 0), n - 1);
    const target = chain[at];

    t.line(9)
      .say(
        'Every node in a doubly linked list holds a second reference, to the node before it. ' +
          'That costs a pointer per node and buys two things: the list can be walked backwards, ' +
          'and a node already in hand can be removed without finding its predecessor first.',
      )
      // Emitted, not merely armed: the backwards walk arms its own step before anything has
      // been emitted, so this opening was discarded unread.
      .note('a pointer each way');

    // Walking backwards, which a singly linked list cannot do at all.
    const backwards: string[] = [];
    // The two things the prev links buy are the two phases of the run: the walk, then the delete.
    if (n > 0) {
      t.line(10)
        .say('The first of those two: a walk from the tail back to the head, one prev at a time.')
        .phase('walk back');
    }
    for (let i = n - 1; i >= 0; i--) {
      const id = chain[i];
      if (id === undefined) continue;
      backwards.push(String(t.value(id)));
      t.line(10)
        .say(
          i === n - 1
            ? `Start at the tail, ${String(t.value(id))}, and follow prev instead of next.`
            : `Back to ${String(t.value(id))}.`,
        )
        .pointer('n', id);
      t.visit(id);
    }
    t.line(10)
      .say(
        `Backwards the values read ${backwards.join(', ')}. A singly linked list cannot do this ` +
          'at any price short of walking from the head for every step.',
      )
      .pointer('n', null);
    t.auxiliary('cost', 'map', { 'backwards walk': plural(n, 'step') });

    if (target === undefined) {
      t.line(2).say('The list is empty, so there is nothing to remove.');
      return t.finish();
    }

    const before = at > 0 ? chain[at - 1] : undefined;
    const after = at < n - 1 ? chain[at + 1] : undefined;

    t.line(2)
      .say(
        `Now remove ${String(t.value(target))}. The node itself is in hand — imagine it came ` +
          'from a lookup table or an iterator — so no walk is needed to reach it.',
      )
      .highlightNode([target], 'swap');
    t.pointer('node', target);
    // Hung on the step after the node is in hand, not on an announcement in front of it: the
    // tick marks the state the label names.
    t.phase('delete');

    t.line(before === undefined ? 4 : 3)
      .say(
        before === undefined
          ? 'It has no predecessor, so it was the head and the head moves on.'
          : `Its predecessor ${String(t.value(before))} is right there in node.prev. Point that ` +
              'one past the node being removed.',
      )
      .highlightNode(before === undefined ? [] : [before], 'compare');
    if (before !== undefined) t.link(before, after ?? null);

    t.line(after === undefined ? 6 : 5)
      .say(
        after === undefined
          ? 'It has no successor, so it was the tail and the tail steps back.'
          : `And ${String(t.value(after))} on the other side has its prev set back past it too. ` +
              'Both sides of the gap are closed, and the node is out.',
      )
      .highlightNode(after === undefined ? [] : [after], 'compare');

    if (before === undefined && after !== undefined) t.pointer('head', after);
    // And the other end, which the step above narrates ("it was the tail and the tail steps
    // back") and line 6 of the displayed source performs (`else list.tail = node.prev`). It was
    // never executed: `deleteNode` takes the label off with the node and nothing replaced it, so
    // removing the last node of [1, 2, 3] left a list with no tail at all while the sentence
    // beside it said the tail had moved.
    if (after === undefined && before !== undefined) t.pointer('tail', before);
    t.deleteNode(target);
    t.pointer('node', null);

    const left = t.chain();
    t.line(3)
      .say(
        `Done in two assignments, whatever the length of the list. A singly linked list holding ` +
          `the same node would first have had to walk ${plural(at, 'node')} from the head to ` +
          'find the one pointing at it — that walk is the whole difference.',
      )
      .highlightNode(left, 'found');
    t.auxiliary('cost', 'map', {
      'backwards walk': plural(n, 'step'),
      'this delete': '2 writes',
      'singly would walk': plural(at, 'node'),
    });
    return t.finish();
  },
});
