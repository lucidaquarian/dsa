import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateJoinInput, joinSchema, type JoinInput } from './input';

const source = `function intersection(a: Node | null, b: Node | null): Node | null {
  let p = a, q = b;
  while (p !== q) {                           // null === null ends it too
    p = p === null ? b : p.next;              // at the end, switch to the other list
    q = q === null ? a : q.next;
  }
  return p;                                   // the join, or null if there is none
}
`;

export const listIntersection = defineAlgorithm({
  id: 'list-intersection',
  name: 'Where two lists join',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n + m)', worst: 'O(n + m)' }, space: 'O(1)' },
  tags: ['two-pointers', 'shared-tail', 'constant-space'],
  source: { ts: source },
  inputSchema: joinSchema,
  generateInput: (seed) => generateJoinInput(seed),
  run(input: JoinInput) {
    const aLen = input.a.length;
    const bLen = input.b.length;
    const all = [...input.a, ...input.b, ...input.shared];
    const ids = all.map((_, i) => `n${String(i)}`);
    const aIds = ids.slice(0, aLen);
    const bIds = ids.slice(aLen, aLen + bLen);
    const sharedIds = ids.slice(aLen + bLen);

    /**
     * Both lists run into the same nodes, so the shared tail has two predecessors. That cannot
     * come from a single chain, so the starting snapshot is built directly: A's last node and
     * B's last node both point at the first shared node.
     */
    const base = createLinkedSnapshot(all);
    const next: Record<string, string | null> = { ...base.next };
    const join = sharedIds[0] ?? null;
    const aLast = aIds[aLen - 1];
    const bLast = bIds[bLen - 1];
    if (aLast !== undefined) next[aLast] = join;
    if (bLast !== undefined) next[bLast] = join;
    const lastShared = sharedIds[sharedIds.length - 1];
    if (lastShared !== undefined) next[lastShared] = null;

    const t = new LinkedTracer({
      ...base,
      next,
      pointers: {
        ...(aIds[0] === undefined ? {} : { head: aIds[0] }),
        ...(bIds[0] === undefined ? {} : { b: bIds[0] }),
      },
    });

    const headA = aIds[0] ?? join;
    const headB = bIds[0] ?? join;

    if (headA === null && headB === null) {
      t.line(2).say('Both lists are empty, so there is nothing to join.').note('empty');
      t.auxiliary('walk', 'map', { join: 'none' });
      return t.finish();
    }

    t.line(2)
      .say(
        (join === null
          ? 'These two lists never meet. '
          : 'These two lists run into the same tail. ') +
          'The lists are different lengths, so walking both from the front compares nodes that ' +
          'are not the same distance from the end. The fix is to make both walks the same ' +
          'length: when a pointer runs off one list, send it to the head of the other. Each ' +
          'then covers both lists exactly once, so they arrive together.',
      )
      .pointer('p', headA);
    t.pointer('q', headB);

    let p: string | null = headA;
    let q: string | null = headB;
    let steps = 0;
    let switches = 0;
    const limit = 2 * (all.length + 2);

    while (p !== q && steps < limit) {
      const pNext: string | null = p === null ? headB : t.nextOf(p);
      const qNext: string | null = q === null ? headA : t.nextOf(q);
      if (p === null) switches++;
      if (q === null) switches++;
      p = pNext;
      q = qNext;
      steps++;
      t.line(4)
        .say(
          `Step ${String(steps)}: p on ${String(p === null ? 'the end' : t.value(p))}, ` +
            `q on ${String(q === null ? 'the end' : t.value(q))}.`,
        )
        .pointer('p', p);
      t.pointer('q', q);
      if (p !== null) t.highlightNode([p], 'compare');
      t.auxiliary('walk', 'map', { steps, switches });
    }

    const joinedAt = p !== null && p === q ? p : null;
    t.line(7)
      .say(
        joinedAt !== null
          ? `Both pointers are on ${String(t.value(joinedAt))}, which is where the lists join ` +
              `— after ${plural(steps, 'step')} and ${plural(switches, 'switch', 'switches')}. Each walked ` +
              'the length of both lists, which is why they lined up.'
          : `Both pointers ran off the end together after ${plural(steps, 'step')}. The lists ` +
              'share no nodes, and null meeting null is the same test as meeting at a join — ' +
              'no separate case is needed.',
      )
      .highlightNode(joinedAt === null ? [] : [joinedAt], 'found');
    t.highlightNode([], 'compare');
    t.pointer('p', null);
    t.pointer('q', null);
    t.line(7).auxiliary('walk', 'map', {
      join: joinedAt === null ? 'none' : t.value(joinedAt),
      steps,
      switches,
    });
    return t.finish();
  },
});
