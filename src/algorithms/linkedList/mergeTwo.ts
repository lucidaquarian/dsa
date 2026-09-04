import { createLinkedSnapshot } from '@/engine/reducers/linked';
import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateTwoListInput, twoListSchema, type TwoListInput } from './input';

const source = `function mergeSorted(a: Node | null, b: Node | null): Node | null {
  const stub = { next: null };                // a node that is thrown away at the end
  let tail = stub;
  while (a !== null && b !== null) {
    if (a.value <= b.value) { tail.next = a; a = a.next; }
    else { tail.next = b; b = b.next; }
    tail = tail.next;
  }
  tail.next = a !== null ? a : b;             // whatever is left is already in order
  return stub.next;
}
`;

export const listMergeTwo = defineAlgorithm({
  id: 'list-merge-two',
  name: 'Merge two sorted lists',
  category: 'linked-list',
  structure: 'linked',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['merge', 'stable', 'in-place', 'pointers'],
  source: { ts: source },
  inputSchema: twoListSchema,
  generateInput: (seed) => generateTwoListInput(seed),
  run(input: TwoListInput) {
    const aLen = input.a.length;
    const all = [...input.a, ...input.b].map((_, i) => `n${String(i)}`);
    const aIds = all.slice(0, aLen);
    const bIds = all.slice(aLen);

    /**
     * The two lists have to be separate in the very first frame, not severed by an event on
     * the first step — otherwise the page opens by showing one list of seven where the problem
     * is two lists of two and five.
     */
    const base = createLinkedSnapshot([...input.a, ...input.b]);
    const lastOfA = aIds[aLen - 1];
    const t = new LinkedTracer({
      ...base,
      next: lastOfA === undefined ? base.next : { ...base.next, [lastOfA]: null },
      pointers: {
        ...(aIds[0] === undefined ? {} : { head: aIds[0], a: aIds[0] }),
        ...(bIds[0] === undefined ? {} : { b: bIds[0] }),
        ...(aIds[0] === undefined && bIds[0] !== undefined ? { head: bIds[0] } : {}),
      },
    });

    if (all.length === 0) {
      t.line(2).say('Both lists are empty.').note('empty');
      t.auxiliary('merge', 'map', { taken: 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        'Two lists, each already in order. Merging them needs no comparisons beyond the fronts: ' +
          'whichever front is smaller is the smallest value left anywhere, so it goes next. ' +
          'Nothing is copied — the nodes are relinked where they stand.',
      )
      .note('start');

    let a: string | null = aIds[0] ?? null;
    let b: string | null = bIds[0] ?? null;
    let tail: string | null = null;
    let head: string | null = null;
    let taken = 0;
    let comparisons = 0;

    const take = (which: 'a' | 'b'): void => {
      const node = which === 'a' ? a : b;
      if (node === null) return;
      if (tail === null) {
        head = node;
        t.pointer('head', head);
      } else {
        t.link(tail, node);
      }
      tail = node;
      taken++;
      t.visit(node);
      if (which === 'a') a = t.nextOf(node);
      else b = t.nextOf(node);
      t.pointer('a', a);
      t.pointer('b', b);
      t.pointer('tail', tail);
    };

    while (a !== null && b !== null) {
      comparisons++;
      const av = t.value(a);
      const bv = t.value(b);
      t.line(5)
        .say(`Compare the two fronts: ${String(av)} and ${String(bv)}.`)
        .highlightNode([a, b], 'compare');
      if (Number(av) <= Number(bv)) {
        t.line(5).say(`${String(av)} is not greater, so it goes next.`);
        take('a');
      } else {
        t.line(6).say(`${String(bv)} is smaller, so it goes next.`);
        take('b');
      }
      t.auxiliary('merge', 'map', { taken, comparisons });
    }

    const rest = a ?? b;
    if (rest !== null) {
      t.line(9)
        .say(
          `One list is finished, so the rest of the other is already in order and larger than ` +
            'everything placed so far. Link the whole tail on at once — no more comparisons.',
        )
        .highlightNode([], 'compare');
      if (tail === null) {
        head = rest;
        t.pointer('head', head);
      } else {
        t.link(tail, rest);
      }
      let walk: string | null = rest;
      while (walk !== null) {
        taken++;
        t.visit(walk);
        walk = t.nextOf(walk);
      }
    }

    t.line(10)
      .say(
        `Merged ${String(taken)} nodes with ${String(comparisons)} comparisons — one per node ` +
          'placed while both lists were still running, and none at all for the tail. Equal ' +
          'values take from the first list first, which is what makes this stable and what ' +
          'makes merge sort built on it stable too.',
      )
      .highlightNode([], 'compare');
    t.pointer('a', null);
    t.pointer('b', null);
    t.pointer('tail', null);
    t.auxiliary('merge', 'map', { taken, comparisons, 'of nodes': all.length });
    return t.finish();
  },
});
