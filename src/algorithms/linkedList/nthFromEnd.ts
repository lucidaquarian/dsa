import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateNthInput, nthSchema, type NthInput } from './input';

const source = `function nthFromEnd(head: Node | null, n: number): Node | null {
  let lead = head;
  for (let i = 0; i < n; i++) {               // open a gap of n nodes
    if (lead === null) return null;           // the list is shorter than n
    lead = lead.next;
  }
  let trail = head;
  while (lead !== null) {                     // then move both together
    lead = lead.next;
    trail = trail.next;
  }
  return trail;                               // lead fell off the end n ahead
}
`;

export const listNthFromEnd = defineAlgorithm({
  id: 'list-nth-from-end',
  name: 'Nth node from the end',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['two-pointers', 'single-pass', 'constant-space'],
  source: { ts: source },
  inputSchema: nthSchema,
  generateInput: (seed) => generateNthInput(seed),
  run(input: NthInput) {
    const t = LinkedTracer.fromValues(input.values);
    const chain = t.chain();
    const size = chain.length;
    const n = Math.max(1, input.n);

    if (size === 0) {
      t.line(2).say('An empty list has no nodes to count back from.').note('empty');
      t.auxiliary('gap', 'map', { n, found: false });
      return t.finish();
    }

    t.line(2)
      .say(
        `Counting ${String(n)} back from the end means knowing where the end is, which a ` +
          'linked list will only tell you by being walked. Instead of walking it twice, open a ' +
          `gap of ${String(n)} nodes between two pointers and then move both together: when ` +
          'the leader falls off the end, the follower is exactly that far behind it.',
      )
      .pointer('lead', chain[0] ?? null);

    let lead: string | null = chain[0] ?? null;
    for (let i = 0; i < n; i++) {
      if (lead === null) {
        t.line(4)
          .say(
            `The list ran out after ${String(i)} ${i === 1 ? 'node' : 'nodes'}, which is fewer ` +
              `than ${String(n)}. There is no ${String(n)}th node from the end.`,
          )
          .highlightNode(chain, 'error');
        t.highlightNode([], 'compare');
        t.pointer('lead', null);
        t.line(4).auxiliary('gap', 'map', { n, 'of nodes': size, found: false });
        return t.finish();
      }
      lead = t.nextOf(lead);
      t.line(5)
        .say(`Open the gap: ${String(i + 1)} of ${String(n)}.`)
        .pointer('lead', lead);
      if (lead !== null) t.highlightNode([lead], 'compare');
    }

    let trail: string | null = chain[0] ?? null;
    t.line(7)
      .say(
        `The gap is ${String(n)} wide. Now the follower starts at the head and both move ` +
          'together, keeping that distance.',
      )
      .pointer('trail', trail);
    t.highlightNode([], 'compare');

    let steps = 0;
    while (lead !== null) {
      lead = t.nextOf(lead);
      trail = trail === null ? null : t.nextOf(trail);
      steps++;
      t.line(10)
        .say(
          `Both move on. Follower is on ${String(trail === null ? '—' : t.value(trail))}, ` +
            `leader ${lead === null ? 'has left the list' : `on ${String(t.value(lead))}`}.`,
        )
        .pointer('lead', lead);
      t.pointer('trail', trail);
      if (trail !== null) t.visit(trail);
    }

    const at = trail === null ? -1 : chain.indexOf(trail);
    t.line(12)
      .say(
        `The leader is off the end, so the follower is on the ${String(n)}th node from it: ` +
          `${String(trail === null ? '—' : t.value(trail))}, at index ${String(at)} of ` +
          `${String(size)}. One pass, two pointers, and the length never needed counting.`,
      )
      .highlightNode(trail === null ? [] : [trail], 'found');
    t.pointer('lead', null);
    t.line(12).auxiliary('gap', 'map', {
      n,
      'of nodes': size,
      'index from the front': at,
      steps,
      found: true,
    });
    return t.finish();
  },
});
