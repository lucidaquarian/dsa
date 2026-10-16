import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generatePalindromeInput, listSchema } from './input';
import type { ListInput } from './types';

const source = `function isPalindrome(head: Node | null): boolean {
  let slow = head, fast = head;
  while (fast.next !== null && fast.next.next !== null) {
    slow = slow.next; fast = fast.next.next;  // slow ends just before the middle
  }
  let back = reverse(slow.next);              // reverse the second half in place
  slow.next = null;                           // and sever it from the first
  let front = head;
  while (back !== null) {
    if (front.value !== back.value) return false;
    front = front.next; back = back.next;
  }
  return true;
}
`;

export const listPalindrome = defineAlgorithm({
  id: 'list-palindrome',
  name: 'Is the list a palindrome?',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['two-pointers', 'reversal', 'constant-space'],
  source: { ts: source },
  inputSchema: listSchema,
  generateInput: (seed) => generatePalindromeInput(seed),
  run(input: ListInput) {
    const t = LinkedTracer.fromValues(input.values);
    const chain = t.chain();
    const n = chain.length;

    if (n < 2) {
      t.line(2)
        // Same two cases as the guard on the merge-sort page, and the count was being printed
        // without the noun: "A list of 0 reads the same either way."
        .say(
          n === 0
            ? 'An empty list reads the same either way.'
            : 'A list of one node reads the same either way.',
        )
        .note('trivially a palindrome');
      t.auxiliary('check', 'map', { palindrome: true });
      return t.finish();
    }

    t.line(2)
      .say(
        'Reading a list backwards is the difficulty: the links only go one way and there is no ' +
          'index to count down from. Copying the values into an array would settle it in O(n) ' +
          'space. Instead: find the middle, reverse the back half where it stands, and walk ' +
          'the two halves towards each other.',
      )
      .pointer('slow', chain[0] ?? null);
    // The three phases the opening names: find the middle, reverse the back half, then walk the
    // two halves towards each other. All three on every input the algorithm actually runs on,
    // down to two nodes — the n < 2 guard above returns a two-step trace, which has no axis to
    // label whatever it emits, rather than a run that reaches some of its phases and not others.
    // That is the distinction `stepAxis.test.ts` pins: floyd's second pointer walk and
    // nth-from-end's in-step walk are skipped on inputs the generator produces, so those pages
    // flicker and are left plain; this one does not.
    t.line(2)
      .say(
        'Fast starts on the same node and moves two for every one of slow, so slow finishes halfway.',
      )
      .pointer('fast', chain[0] ?? null);
    t.phase('find middle');

    let slow = chain[0] ?? null;
    let fast: string | null = chain[0] ?? null;
    while (fast !== null && t.nextOf(fast) !== null) {
      const second = t.nextOf(t.nextOf(fast) ?? '');
      if (second === null) break;
      slow = slow === null ? null : t.nextOf(slow);
      fast = second;
      t.line(4)
        .say(`Slow to ${String(slow === null ? '—' : t.value(slow))}.`)
        .pointer('slow', slow);
      t.pointer('fast', fast);
    }

    const backHead = slow === null ? null : t.nextOf(slow);
    t.line(6)
      .say(
        'Slow has stopped just before the second half. Sever the list there and reverse what ' +
          'follows, so the back half now runs the other way and can be walked alongside the ' +
          'front.',
      )
      .phase('reverse back');
    t.pointer('fast', null);

    // reverse the back half by relinking, then sever the front from it
    const backIds: string[] = [];
    for (let id = backHead; id !== null; id = t.nextOf(id)) backIds.push(id);
    if (slow !== null) t.link(slow, null);
    for (let i = backIds.length - 1; i > 0; i--) {
      const from = backIds[i];
      const to = backIds[i - 1];
      if (from && to) t.link(from, to);
    }
    const lastBack = backIds[backIds.length - 1];
    const firstBack = backIds[0];
    if (firstBack) t.link(firstBack, null);
    t.line(8)
      .say(
        'The back half is severed and reversed, so its last node is now its front. One pointer ' +
          'starts there and one at the head, and they walk towards each other.',
      )
      .pointer('back', lastBack ?? null);
    t.pointer('front', chain[0] ?? null);
    t.pointer('slow', null);
    t.phase('walk in');

    let front: string | null = chain[0] ?? null;
    let back: string | null = lastBack ?? null;
    let same = true;
    let comparisons = 0;

    while (back !== null && front !== null) {
      comparisons++;
      const equal = t.value(front) === t.value(back);
      t.line(10)
        .say(
          `${String(t.value(front))} against ${String(t.value(back))}: ` +
            (equal ? 'a match.' : 'not equal, so it is not a palindrome.'),
        )
        .highlightNode([front, back], equal ? 'found' : 'error');
      if (!equal) {
        same = false;
        break;
      }
      front = t.nextOf(front);
      back = t.nextOf(back);
      t.pointer('front', front);
      t.pointer('back', back);
      t.auxiliary('check', 'map', { comparisons, 'so far': 'matching' });
    }

    t.line(same ? 13 : 10)
      .say(
        same
          ? `Every pair matched, over ${plural(comparisons, 'comparison')}, so the list reads the ` +
              'same both ways. Only two pointers were used — the reversal happened in the ' +
              'nodes themselves, which is what keeps this to constant space.'
          : `A pair did not match after ${plural(comparisons, 'comparison')}, so the list is not ` +
              'a palindrome. There is no need to check the rest.',
      )
      .highlightNode(same ? chain : [], 'found');
    t.pointer('front', null);
    t.pointer('back', null);
    t.line(same ? 13 : 10).auxiliary('check', 'map', {
      palindrome: same,
      comparisons,
      'of nodes': n,
    });
    return t.finish();
  },
});
