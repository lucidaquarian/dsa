import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { dupSchema, generateDupInput } from './input';
import type { ListInput } from './types';

const source = `function removeDuplicates(head: Node | null): Node | null {
  let cur = head;
  while (cur !== null && cur.next !== null) {
    if (cur.value === cur.next.value)
      cur.next = cur.next.next;               // drop the neighbour, stay put
    else
      cur = cur.next;                         // different, so move on
  }
  return head;
}
`;

export const listRemoveDuplicates = defineAlgorithm({
  id: 'list-remove-duplicates',
  name: 'Remove duplicates from a sorted list',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['requires-sorted', 'single-pass', 'in-place'],
  source: { ts: source },
  inputSchema: dupSchema,
  generateInput: (seed) => generateDupInput(seed),
  run(input: ListInput) {
    const t = LinkedTracer.fromValues(input.values);
    const n = t.chain().length;

    if (n === 0) {
      t.line(2).say('An empty list has no duplicates.').note('empty');
      t.auxiliary('pass', 'map', { removed: 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        'The list is sorted, so equal values are neighbours — there is no need to remember ' +
          'anything about what has been seen. Compare each node with the one after it: same ' +
          'value, unlink it; different, move on.',
      )
      .pointer('cur', t.at('head'));

    let cur: string | null = t.at('head');
    let removed = 0;
    let comparisons = 0;

    while (cur !== null) {
      const next: string | null = t.nextOf(cur);
      if (next === null) break;
      comparisons++;
      const same = t.value(cur) === t.value(next);
      t.line(4)
        .say(
          `Compare ${String(t.value(cur))} with ${String(t.value(next))}: ` +
            (same ? 'the same.' : 'different.'),
        )
        .highlightNode([cur, next], same ? 'error' : 'compare');
      if (same) {
        const after = t.nextOf(next);
        t.line(5)
          .say(`Unlink the duplicate ${String(t.value(next))} and stay where we are.`)
          .link(cur, after);
        t.deleteNode(next);
        removed++;
        // stay on cur: the new neighbour may be another copy of the same value
      } else {
        cur = next;
        t.line(7).say('Different values, so step forward.').pointer('cur', cur);
      }
      t.auxiliary('pass', 'map', { removed, comparisons });
    }

    const left = t.chain();
    t.line(9)
      .say(
        `Removed ${plural(removed, 'duplicate')}, leaving ` +
          `${plural(left.length, 'distinct value')} in ${plural(comparisons, 'comparison')}. ` +
          'Staying put after an unlink is what handles ' +
          'three or more of the same value in a row; stepping forward instead would skip past ' +
          'the second copy.',
      )
      .highlightNode([], 'compare');
    t.highlightNode([], 'error');
    t.pointer('cur', null);
    t.line(9).auxiliary('pass', 'map', {
      removed,
      comparisons,
      'values left': left.length,
      'of nodes': n,
    });
    return t.finish();
  },
});
