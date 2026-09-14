import { plural } from '@/engine/describe';
import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListInput, listSchema } from './input';
import type { ListInput } from './types';

const source = `// Each node stores ONE word: the XOR of both neighbours' addresses.
// There is no next and no prev.
function traverse(head: Node): void {
  let prev = 0, cur = addressOf(head);
  while (cur !== 0) {
    visit(cur);
    const next = read(cur).link ^ prev;       // undo the XOR with the side we came from
    prev = cur;
    cur = next;
  }
}
`;

/**
 * Made-up addresses, but deliberately unevenly spaced. A constant stride makes the XORs of
 * different pairs collide — with 16 bytes between every node, half the stored words come out
 * identical — which would suggest the field carries less than it does. Real allocations are not
 * evenly spaced either.
 */
const BASE = 0x100;
const GAPS = [0x18, 0x28, 0x10, 0x30, 0x20, 0x38, 0x48, 0x14, 0x24, 0x34, 0x1c, 0x2c];
const hex = (n: number): string => `0x${n.toString(16).toUpperCase().padStart(3, '0')}`;

export const listXor = defineAlgorithm({
  id: 'linked-list-xor',
  name: 'XOR linked list',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['xor', 'conceptual', 'address-arithmetic'],
  source: { ts: source },
  inputSchema: listSchema,
  generateInput: (seed) => generateListInput(seed, 6),
  run(input: ListInput) {
    const values = input.values;
    const n = values.length;
    const base = createLinkedSnapshot(values);
    const ids = values.map((_, i) => `n${String(i)}`);
    const address = (i: number): number => GAPS.slice(0, i).reduce((sum, gap) => sum + gap, BASE);

    /**
     * No node points at anything to start with, because in an XOR list no node ever does. The
     * row is placed by `layout` instead of by following links, so the nodes can be drawn in
     * order while the picture still shows what the structure really holds: no arrows at all.
     */
    const t = new LinkedTracer({
      ...base,
      next: Object.fromEntries(ids.map((id) => [id, null])),
      layout: [...ids],
      pointers: {},
    });

    /** stored[i] = address(i-1) XOR address(i+1), with 0 standing in for "off the end". */
    const stored = values.map((_, i) => {
      const before = i === 0 ? 0 : address(i - 1);
      const after = i === n - 1 ? 0 : address(i + 1);
      return before ^ after;
    });

    t.line(1).say(
      'Every node here stores a single word, and it is not a pointer to anything. It is the ' +
        'XOR of the addresses of both neighbours. So there are no arrows to draw yet: nothing ' +
        'in this structure records where the next node is.',
    );
    t.auxiliary(
      'memory',
      'map',
      Object.fromEntries(
        values.map((v, i) => [`${hex(address(i))} (${String(v)})`, hex(stored[i] ?? 0)]),
      ),
    );

    t.line(2)
      .say(
        'XOR is its own inverse: a ⊕ b ⊕ b is a again. So a node reached from one neighbour ' +
          'can give up the other — XOR the stored word with the address you just came from, ' +
          'and what falls out is where to go next. Knowing one neighbour is the price of ' +
          'knowing the other.',
      )
      // Emitted, not merely armed: the walk arms its own step before anything has been emitted,
      // so the sentence the whole page rests on was discarded unread.
      .note('its own inverse');

    let prev = 0;
    let cur = 0;
    let derived = 0;
    for (let i = 0; i < n; i++) {
      const id = ids[i];
      if (id === undefined) break;
      cur = address(i);
      derived = (stored[i] ?? 0) ^ prev;
      t.line(6)
        .say(
          `At ${hex(cur)} holding ${String(values[i] ?? 0)}. Came from ` +
            `${prev === 0 ? 'nowhere — this is the head, so the address we came from is 0' : hex(prev)}.`,
        )
        .highlightNode([id], 'active');
      t.visit(id);
      t.line(7).say(
        `${hex(stored[i] ?? 0)} ⊕ ${hex(prev)} = ${derived === 0 ? '0' : hex(derived)}` +
          (derived === 0
            ? ', which is 0 — the end of the list, and the only stopping signal there is.'
            : `, so the next node is at ${hex(derived)}. Draw that link: it was computed, not stored.`),
      );
      const nextId = ids[i + 1];
      if (derived !== 0 && nextId !== undefined) t.link(id, nextId);
      t.auxiliary('step', 'map', {
        prev: hex(prev),
        cur: hex(cur),
        stored: hex(stored[i] ?? 0),
        next: derived === 0 ? 'end' : hex(derived),
      });
      prev = cur;
    }

    t.line(5)
      .say(
        `All ${plural(Math.max(n - 1, 0), 'link')} in the picture were worked out on the way ` +
          'past, from one word per node instead of two. The same words run the list backwards ' +
          'just as well: start at the tail with 0 behind you and the identical arithmetic walks ' +
          'the other way. One field, both directions.',
      )
      .highlightNode(ids, 'found');
    t.auxiliary('step', 'map', {
      'words per node': 1,
      'a doubly linked list': '2 words per node',
      'random access': 'impossible',
    });
    return t.finish();
  },
});
