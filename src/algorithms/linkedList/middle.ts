import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListInput, listSchema } from './input';
import type { ListInput } from './types';

const source = `function middle(head: Node | null): Node | null {
  let slow = head, fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;                         // one step
    fast = fast.next.next;                    // two steps
  }
  return slow;                                // fast at the end, slow halfway
}
`;

export const listMiddle = defineAlgorithm({
  id: 'list-middle',
  name: 'Middle of a list',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['two-pointers', 'single-pass', 'constant-space'],
  source: { ts: source },
  inputSchema: listSchema,
  generateInput: (seed) => generateListInput(seed, 7),
  run(input: ListInput) {
    const t = LinkedTracer.fromValues(input.values);
    const chain = t.chain();
    const n = chain.length;

    if (n === 0) {
      t.line(2).say('An empty list has no middle.').note('empty');
      t.auxiliary('walk', 'map', { steps: 0, middle: '—' });
      return t.finish();
    }

    t.line(2)
      .say(
        'A linked list does not know its own length, so finding the middle looks like it needs ' +
          'two passes: one to count, one to walk halfway. It does not. Move one pointer a step ' +
          'at a time and another two at a time — when the fast one reaches the end, the slow ' +
          'one is exactly halfway, because it has taken half as many steps.',
      )
      .pointer('slow', chain[0] ?? null);
    t.pointer('fast', chain[0] ?? null);

    let slow = chain[0] ?? null;
    let fast: string | null = chain[0] ?? null;
    let steps = 0;

    while (fast !== null && t.nextOf(fast) !== null) {
      slow = slow === null ? null : t.nextOf(slow);
      const once: string | null = t.nextOf(fast);
      fast = once === null ? null : t.nextOf(once);
      steps++;
      t.line(4)
        .say(
          `Slow moves to ${String(slow === null ? '—' : t.value(slow))}, fast to ` +
            `${String(fast === null ? '—' : t.value(fast))}.`,
        )
        .pointer('slow', slow);
      t.pointer('fast', fast);
      if (slow !== null) t.visit(slow);
      t.auxiliary('walk', 'map', {
        steps,
        'slow is at index': slow === null ? -1 : chain.indexOf(slow),
      });
    }

    const at = slow === null ? -1 : chain.indexOf(slow);
    t.line(7)
      .say(
        `The fast pointer has run out of list after ${String(steps)} ` +
          `${steps === 1 ? 'move' : 'moves'}, so slow is on ` +
          `${String(slow === null ? '—' : t.value(slow))} at index ${String(at)} — the middle ` +
          `of ${String(n)}. With an even number of nodes this lands on the second of the two ` +
          'middle ones; starting fast one node ahead lands on the first instead.',
      )
      .highlightNode(slow === null ? [] : [slow], 'found');
    t.pointer('fast', null);
    t.line(7).auxiliary('walk', 'map', {
      steps,
      'middle index': at,
      'of nodes': n,
      middle: slow === null ? '—' : t.value(slow),
    });
    return t.finish();
  },
});
