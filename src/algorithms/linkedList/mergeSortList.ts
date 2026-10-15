import { defineAlgorithm } from '@/engine/registry';
import { LinkedTracer } from '@/engine/tracer';
import { generateListInput, listSchema } from './input';
import type { ListInput } from './types';

const source = `function sortList(head: Node | null): Node | null {
  for (let width = 1; ; width *= 2) {         // merge runs of 1, then 2, then 4...
    let rest = head, merged = null, tail = null, runs = 0;
    while (rest !== null) {
      runs++;
      const left = rest;
      const right = cut(left, width);         // sever the first width nodes
      rest = cut(right, width);               // and the width after those
      const piece = mergeSorted(left, right); // two sorted runs, one sorted run
      if (tail === null) merged = piece;
      else tail.next = piece;
      tail = lastOf(piece);
    }
    head = merged;
    if (runs <= 1) return head;               // one run left means it is sorted
  }
}
`;

export const listMergeSort = defineAlgorithm({
  id: 'list-merge-sort',
  name: 'Merge sort on a list',
  category: 'linked-list',
  structure: 'linked',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(1)',
  },
  tags: ['merge', 'stable', 'bottom-up', 'constant-space'],
  source: { ts: source },
  inputSchema: listSchema,
  generateInput: (seed) => generateListInput(seed, 8),
  run(input: ListInput) {
    const t = LinkedTracer.fromValues(input.values);
    const n = t.chain().length;

    if (n < 2) {
      // `listSchema`'s size starts at 0, so the guard covers two cases and only ever described
      // one of them: a reader who empties the Values box was told about a node that is not there.
      t.line(2)
        .say(
          n === 0
            ? 'An empty list is already sorted: there is nothing to merge, and nothing to merge it with.'
            : 'A list of one node is already sorted.',
        )
        .note('too small');
      t.auxiliary('passes', 'map', { passes: 0, merges: 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        'Merge sort on an array splits recursively and needs a stack. A list does not have to: ' +
          'treat every node as a sorted run of one, merge neighbouring runs into runs of two, ' +
          'then four, and so on. Each pass rebuilds the whole list, and nothing is held aside ' +
          'but a handful of pointers.',
      )
      .note('start');

    /** Walks `count` nodes from `start` and severs the link after them, returning what follows. */
    const cut = (start: string | null, count: number): string | null => {
      if (start === null) return null;
      let at = start;
      for (let i = 1; i < count; i++) {
        const next = t.nextOf(at);
        if (next === null) return null;
        at = next;
      }
      const rest = t.nextOf(at);
      if (rest !== null) t.link(at, null);
      return rest;
    };

    /**
     * Merges two severed runs and returns the head, the tail and the length of the result. The
     * length is counted here because the second run is short whenever the list runs out, so the
     * piece is not `width * 2` nodes and nothing outside this function knows how many it is.
     */
    const merge = (
      left: string | null,
      right: string | null,
    ): { head: string | null; tail: string | null; size: number } => {
      let a = left;
      let b = right;
      let head: string | null = null;
      let tail: string | null = null;
      let size = 0;
      const attach = (node: string): void => {
        size += 1;
        if (tail === null) head = node;
        else t.link(tail, node);
        tail = node;
      };
      while (a !== null && b !== null) {
        comparisons++;
        if (Number(t.value(a)) <= Number(t.value(b))) {
          const next = t.nextOf(a);
          attach(a);
          a = next;
        } else {
          const next = t.nextOf(b);
          attach(b);
          b = next;
        }
      }
      let rest = a ?? b;
      while (rest !== null) {
        const next = t.nextOf(rest);
        attach(rest);
        rest = next;
      }
      return { head, tail, size };
    };

    let head: string | null = t.at('head');
    let comparisons = 0;
    let merges = 0;
    let passes = 0;

    for (let width = 1; ; width *= 2) {
      let rest = head;
      let mergedHead: string | null = null;
      let mergedTail: string | null = null;
      let runs = 0;
      passes++;

      t.line(2)
        .say(
          `Pass ${String(passes)}: merge neighbouring runs of ${String(width)} into runs of ` +
            `${String(width * 2)}.`,
        )
        .phase(`runs of ${String(width)}`);

      while (rest !== null) {
        runs++;
        const left: string = rest;
        const right = cut(left, width);
        rest = cut(right, width);
        const piece = merge(left, right);
        if (piece.head === null) break;
        if (mergedTail === null) mergedHead = piece.head;
        else t.link(mergedTail, piece.head);
        mergedTail = piece.tail;
        merges++;
        t.pointer('head', mergedHead);
        // Relinking moves the end of the list as well as its front; left where it started,
        // the tail label would sit over a node with other nodes still to its right.
        t.pointer('tail', mergedTail);
        t.line(9)
          .say(
            right === null
              ? 'An odd run at the end with nothing to merge it against, so it carries over.'
              : `Merged two runs into one sorted run of ${String(piece.size)} nodes.`,
          )
          .auxiliary('passes', 'map', { pass: passes, width, merges, comparisons });
      }

      head = mergedHead;
      t.pointer('head', head);
      t.pointer('tail', mergedTail);
      if (runs <= 1) break;
    }

    const chain = t.chain();
    t.line(15)
      .say(
        `Sorted in ${String(passes)} ${passes === 1 ? 'pass' : 'passes'} over the list and ` +
          `${String(comparisons)} comparisons. The passes double the run length each time, so ` +
          'there are log n of them — the same n log n as array merge sort, but with no second ' +
          'array and no recursion stack, because relinking costs nothing on a list.',
      )
      .highlightNode(chain, 'sorted');
    t.auxiliary('passes', 'map', {
      passes,
      merges,
      comparisons,
      'of nodes': n,
    });
    return t.finish();
  },
});
