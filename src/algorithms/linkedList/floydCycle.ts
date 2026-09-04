import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { cycleSchema, generateCycleInput, type CycleInput } from './input';

const source = `function findCycleStart(head: Node | null): Node | null {
  let slow = head, fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow.next;                         // one step
    fast = fast.next.next;                    // two steps
    if (slow === fast) {                      // they met: there is a cycle
      let at = head;
      while (at !== slow) {                   // now walk both one step at a time
        at = at.next;
        slow = slow.next;
      }
      return at;                              // they meet again at the entrance
    }
  }
  return null;                                // fast ran off the end: no cycle
}
`;

export const floydCycle = defineAlgorithm({
  id: 'floyd-cycle',
  name: "Floyd's cycle detection",
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['two-pointers', 'tortoise-and-hare', 'cycle', 'constant-space'],
  source: { ts: source },
  inputSchema: cycleSchema,
  generateInput: (seed) => generateCycleInput(seed),
  run(input: CycleInput) {
    const t = LinkedTracer.fromValues(input.values);
    const chain = t.chain();
    const n = chain.length;

    if (n === 0) {
      t.line(2).say('An empty list has nothing to walk.').note('empty');
      t.auxiliary('search', 'map', { cycle: false });
      return t.finish();
    }

    const entersAt = input.entersAt >= 0 && input.entersAt < n ? input.entersAt : -1;
    if (entersAt >= 0) {
      const tail = chain[n - 1];
      const target = chain[entersAt];
      if (tail && target) t.link(tail, target);
    }

    t.line(2)
      .say(
        (entersAt >= 0
          ? 'This list loops: the last node points back into it rather than to null. '
          : 'This list ends at null. ') +
          'Two pointers start together, one moving a step at a time and the other two. If ' +
          'there is a loop the fast one cannot escape it and must eventually lap the slow ' +
          'one; if there is not, it runs off the end. Either way it takes no extra memory.',
      )
      .pointer('slow', chain[0] ?? null);
    t.pointer('fast', chain[0] ?? null);

    let slow = chain[0] ?? null;
    let fast = chain[0] ?? null;
    let steps = 0;
    let met: string | null = null;

    while (fast !== null && t.nextOf(fast) !== null) {
      slow = slow === null ? null : t.nextOf(slow);
      const once = t.nextOf(fast);
      fast = once === null ? null : t.nextOf(once);
      steps++;
      t.line(5)
        .say(
          `Step ${String(steps)}: slow is on ${String(slow === null ? '—' : t.value(slow))}, ` +
            `fast on ${String(fast === null ? '—' : t.value(fast))}.`,
        )
        .pointer('slow', slow);
      t.pointer('fast', fast);
      if (slow !== null) t.highlightNode([slow], 'compare');
      if (slow !== null && slow === fast) {
        met = slow;
        t.line(6)
          .say(
            `Both are on ${String(t.value(slow))}. The fast pointer has lapped the slow one, ` +
              'which can only happen inside a loop.',
          )
          .highlightNode([slow], 'found');
        break;
      }
      t.auxiliary('search', 'map', { steps, cycle: 'looking' });
    }

    if (met === null) {
      t.line(15)
        .say(
          'The fast pointer reached the end of the list, so there is nowhere to loop back to ' +
            'and no cycle exists.',
        )
        .highlightNode([], 'compare');
      t.pointer('slow', null);
      t.pointer('fast', null);
      t.line(15).auxiliary('search', 'map', { steps, cycle: false });
      return t.finish();
    }

    t.line(7)
      .say(
        'Now the second half, which is the surprising part. Put one pointer back at the head ' +
          'and leave the other where they met, then move both one step at a time. They meet ' +
          'again exactly at the entrance to the loop — the distance from the head to the ' +
          'entrance equals the distance from the meeting point round to it.',
      )
      .pointer('at', chain[0] ?? null);
    t.highlightNode([], 'compare');

    let at = chain[0] ?? null;
    let walk = 0;
    while (at !== null && slow !== null && at !== slow) {
      at = t.nextOf(at);
      slow = t.nextOf(slow);
      walk++;
      t.line(9)
        .say(`Both step on: ${String(at === null ? '—' : t.value(at))}.`)
        .pointer('at', at);
      t.pointer('slow', slow);
    }

    const startIndex = at === null ? -1 : chain.indexOf(at);
    t.line(12)
      .say(
        `They meet at ${String(at === null ? '—' : t.value(at))}, which is where the loop ` +
          `begins — index ${String(startIndex)} in the list. All of it in ${String(steps + walk)} ` +
          'steps and two pointers, with no record kept of anywhere either has been.',
      )
      .highlightNode(at === null ? [] : [at], 'found');
    t.pointer('fast', null);
    t.pointer('slow', null);
    t.line(12).auxiliary('search', 'map', {
      cycle: true,
      'meeting steps': steps,
      'walk to the entrance': walk,
      'loop starts at index': startIndex,
    });
    return t.finish();
  },
});
