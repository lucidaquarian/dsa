import { plural } from '@/engine/describe';
import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListIndexInput, listIndexSchema } from './input';
import type { ListIndexInput } from './types';

const source = `function traverse(start: Node): void {
  let cur = start;
  do {
    visit(cur);
    cur = cur.next;
  } while (cur !== start);      // no null to stop on; stop on coming back
}

function rotate(start: Node, k: number): Node {
  for (let i = 0; i < k; i++) start = start.next;
  return start;                 // nothing was relinked
}
`;

export const listCircular = defineAlgorithm({
  id: 'linked-list-circular',
  name: 'Circular linked list',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['circular', 'traversal', 'rotation'],
  source: { ts: source },
  inputSchema: listIndexSchema,
  generateInput: (seed) => generateListIndexInput(seed),
  run(input: ListIndexInput) {
    /** The last node points back at the first, so there is no null anywhere in the list. */
    const t = new LinkedTracer(createLinkedSnapshot(input.values, { circular: true }));
    const chain = t.chain();
    const n = chain.length;
    const start = chain[0];

    if (start === undefined) {
      t.line(2).say('An empty list has nothing to circle.');
      return t.finish();
    }

    t.line(2)
      .say(
        'The last node points back at the first, so following next never runs out. That removes ' +
          'the null a singly linked list ends on, and with it the usual way of knowing when to ' +
          'stop — so the stopping test has to become "am I back where I started?" instead.',
      )
      // Emitted, not merely armed: the walk below arms its own step before anything has been
      // emitted, so this opening was discarded unread.
      .note('no end to run out of');

    let cur: string = start;
    let steps = 0;
    do {
      t.line(4)
        .say(`Visit ${String(t.value(cur))}.`)
        .highlightNode([cur], 'active');
      t.pointer('cur', cur);
      t.visit(cur);
      const next = t.nextOf(cur);
      if (next === null) break;
      cur = next;
      steps++;
      t.line(6)
        .say(
          cur === start
            ? `Following next from the last node lands back on ${String(t.value(cur))}, the ` +
                'node we began at. That is the signal to stop — and why the loop tests at the ' +
                'bottom, since testing at the top would stop before visiting anything.'
            : `On to ${String(t.value(cur))}.`,
        )
        // Emitted, not merely armed. This is the step that matters most on this page — the one
        // where following next lands back on the start — and it was thrown away every lap:
        // either the next visit armed over it, or the loop ended with it still pending.
        .note(cur === start ? 'back where we began' : 'follow next');
    } while (cur !== start);

    t.auxiliary('round', 'map', { visited: plural(steps, 'node'), 'stopped on': 'the start' });

    /**
     * Rotation is the point of the shape: no node is privileged, so moving the start pointer is
     * the whole operation. Nothing is relinked, which is what makes it different from rotating
     * an array or a list that ends.
     */
    const by = Math.min(Math.max(input.index, 1), n - 1);
    let head = start;
    for (let i = 0; i < by; i++) {
      const next = t.nextOf(head);
      if (next === null) break;
      head = next;
      t.line(10)
        .say(`Move the start pointer on to ${String(t.value(head))}.`)
        .highlightNode([head], 'compare');
      t.pointer('cur', head);
    }

    const rotated: string[] = [];
    let walk: string = head;
    do {
      rotated.push(String(t.value(walk)));
      const next = t.nextOf(walk);
      if (next === null) break;
      walk = next;
    } while (walk !== head);

    /** Re-rooting the render at the new start is the rotation: the links are untouched. */
    t.line(11)
      .say(
        `Read from the new start the list is ${rotated.join(', ')} — rotated by ` +
          `${plural(by, 'place')}, and not one link was changed. A circular list has no first ` +
          'element of its own; it has whichever one you are pointing at, which is why a ' +
          'rotating buffer is built this way.',
      )
      .pointer('head', head);
    /**
     * The tail is whatever now sits just before the head, and it has to move with it: left where
     * it was it would label a node in the middle of the row, contradicting the frame it is on.
     */
    const beforeHead = t.chain().at(-1) ?? head;
    t.pointer('tail', beforeHead);
    t.pointer('cur', null);
    t.highlightNode(t.chain(), 'found');
    t.auxiliary('round', 'map', {
      visited: plural(steps, 'node'),
      'rotated by': plural(by, 'place'),
      relinked: '0 pointers',
    });
    return t.finish();
  },
});
