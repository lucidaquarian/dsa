import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import {
  clampRange,
  generateMergeSortTreeInput,
  mergeSortTreeSchema,
  type MergeSortTreeInput,
} from './variantInput';

const source = `function build(node: number, lo: number, hi: number): number[] {
  if (lo === hi) return (sorted[node] = [a[lo]]);
  const mid = (lo + hi) >> 1;
  const left = build(2 * node, lo, mid);
  const right = build(2 * node + 1, mid + 1, hi);
  return (sorted[node] = merge(left, right));   // this segment, in order, kept forever
}

function above(node: number, lo: number, hi: number, l: number, r: number, x: number): number {
  if (r < lo || hi < l) return 0;               // disjoint: nothing here to count
  if (l <= lo && hi <= r) return sorted[node].length - upperBound(sorted[node], x);
  const mid = (lo + hi) >> 1;
  return above(2 * node, lo, mid, l, r, x) +
         above(2 * node + 1, mid + 1, hi, l, r, x);
}

function upperBound(s: number[], x: number): number {  // first index holding more than x
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
`;

/** Depth of the halving recursion over `lo..hi`, so the grid knows how many rows it needs. */
function depthOf(lo: number, hi: number): number {
  if (lo >= hi) return 0;
  const mid = (lo + hi) >> 1;
  return 1 + Math.max(depthOf(lo, mid), depthOf(mid + 1, hi));
}

export const mergeSortTree = defineAlgorithm({
  id: 'merge-sort-tree',
  name: 'Merge sort tree (range rank query)',
  category: 'tree',
  structure: 'grid',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log² n)', worst: 'O(log² n)' },
    space: 'O(n log n)',
  },
  tags: ['range query', 'binary search', 'merge sort', 'offline'],
  source: { ts: source },
  inputSchema: mergeSortTreeSchema,
  generateInput: (seed) => generateMergeSortTreeInput(seed),
  run(input: MergeSortTreeInput) {
    const values = input.values.slice();
    const n = values.length;
    const rows = depthOf(0, Math.max(0, n - 1)) + 1;
    const t = GridTracer.empty(Math.max(1, rows), Math.max(1, n), {
      rowLabels: Array.from({ length: Math.max(1, rows) }, (_, d) => `d${d}`),
      colLabels: Array.from({ length: Math.max(1, n) }, (_, i) => String(i)),
    });
    if (n === 0) {
      t.line(2).say('There are no values, so there is nothing to sort or to query.').note('empty');
      return t.finish();
    }
    const [from, to] = clampRange(input.from, input.to, n);
    const x = Number.isFinite(input.threshold) ? Math.trunc(input.threshold) : 0;
    const at = (row: number, col: number): number => Number(t.cell(row, col) ?? 0);
    const span = (lo: number, hi: number): string => (lo === hi ? `${lo}` : `${lo}–${hi}`);

    // ---- build ---------------------------------------------------------------------------
    t.line(1)
      .say(
        'A segment tree normally stores one number per node. This one stores the whole segment, ' +
          'sorted — the merge sort recursion already produces exactly that on the way back up, ' +
          'so the tree costs one merge sort to build and keeps every intermediate result ' +
          'instead of throwing it away.',
      )
      .note('build');

    /** Cells the build actually writes. Not `n` per row: unless `n` is a power of two the
     * deepest rows are partly empty, because one half of a split bottoms out before the other. */
    let stored = 0;

    /** Fills row `depth`, columns `lo..hi`, with the segment in sorted order. */
    const build = (lo: number, hi: number, depth: number): void => {
      if (lo === hi) {
        stored += 1;
        t.line(2)
          .say(`A single index is already sorted: index ${lo} holds ${values[lo] ?? 0}.`)
          .setCell(depth, lo, values[lo] ?? 0);
        return;
      }
      const mid = (lo + hi) >> 1;
      build(lo, mid, depth + 1);
      build(mid + 1, hi, depth + 1);
      const left: number[] = [];
      for (let c = lo; c <= mid; c++) left.push(at(depth + 1, c));
      const right: number[] = [];
      for (let c = mid + 1; c <= hi; c++) right.push(at(depth + 1, c));
      const merged: number[] = [];
      let i = 0;
      let j = 0;
      while (i < left.length || j < right.length) {
        const a = left[i];
        const b = right[j];
        if (b === undefined || (a !== undefined && a <= b)) {
          merged.push(a ?? 0);
          i++;
        } else {
          merged.push(b);
          j++;
        }
      }
      merged.forEach((value, k) => {
        // Armed without a line of its own: the write below arms line 6 anyway, and arming it
        // twice would have thrown the first one away.
        if (k === 0) {
          t.say(
            `Merge the sorted halves ${span(lo, mid)} and ${span(mid + 1, hi)} into ` +
              `${span(lo, hi)}: one pass over both, no comparisons wasted.`,
          );
        }
        t.line(6).setCell(depth, lo + k, value);
      });
      stored += merged.length;
    };
    build(0, n - 1, 0);

    const levels = rows;
    t.line(6)
      .say(
        `The tree is built. Row d0 is the whole array sorted, and each row below it is the same ` +
          `values cut into smaller sorted blocks, down to single values. That is ` +
          `${plural(levels, 'level')} holding ${plural(stored, 'value')} in total — n log n ` +
          'space, the price of keeping every merge.',
      )
      .phase('built');

    // ---- query ---------------------------------------------------------------------------
    const muted: CellRef[] = [];
    const counted: CellRef[] = [];
    const blocks: string[] = [];
    let answer = 0;
    let probes = 0;

    const report = (): void => {
      t.auxiliary('query', 'map', {
        range: span(from, to),
        above: x,
        answer,
        blocks: blocks.length,
        probes,
      });
    };

    /** Counts the values above `x` in one whole block by binary search over its row. */
    const countAbove = (lo: number, hi: number, depth: number): number => {
      const len = hi - lo + 1;
      // `probes` runs across the whole query, so a sentence about one block has to subtract what
      // the blocks before it spent.
      const start = probes;
      let low = 0;
      let high = len;
      t.line(11)
        .say(
          `${span(lo, hi)} lies entirely inside ${span(from, to)}, and row d${depth} holds it ` +
            'sorted. Its values above ' +
            `${x} are a suffix of that block, so a binary search finds where the suffix starts.`,
        )
        .highlightCell(
          Array.from({ length: len }, (_, k) => [depth, lo + k] as CellRef),
          'active',
        );
      while (low < high) {
        const mid = (low + high) >> 1;
        const value = at(depth, lo + mid);
        probes += 1;
        t.line(21)
          .say(
            value <= x
              ? `${value} is not above ${x}, so nothing at or before this position is either: the suffix starts later.`
              : `${value} is above ${x}, so the suffix starts here or earlier.`,
          )
          .highlightCell([[depth, lo + mid]], 'compare');
        if (value <= x) low = mid + 1;
        else high = mid;
        t.line(value <= x ? 21 : 22).pointer('lo', low < len ? [depth, lo + low] : null);
        report();
      }
      const found = len - low;
      // Each turn of the loop reads one position of the block, and the window never returns to a
      // position it has read, so this is the count of values the block actually gave up.
      const read = probes - start;
      const unread = len - read;
      answer += found;
      blocks.push(span(lo, hi));
      for (let k = low; k < len; k++) counted.push([depth, lo + k]);
      t.line(11)
        .say(
          (found === 0
            ? `Nothing in ${span(lo, hi)} is above ${x}: ${plural(read, 'probe')} put the start ` +
              `of the suffix past the end of the block.`
            : `${plural(found, 'value')} in ${span(lo, hi)} ${found === 1 ? 'is' : 'are'} above ` +
              `${x}, and ${plural(read, 'probe')} found where that suffix starts.`) +
            (unread === 0
              ? ' Halving skipped nothing here: the search read every value in the block.'
              : ` ${plural(unread, 'value')} in the block ${unread === 1 ? 'was' : 'were'} ` +
                'never read.'),
        )
        .highlightCell([...counted], 'found');
      report();
      return found;
    };

    const query = (lo: number, hi: number, depth: number): number => {
      if (to < lo || hi < from) {
        for (let c = lo; c <= hi; c++) muted.push([depth, c]);
        t.line(10)
          .say(
            `${span(lo, hi)} lies outside ${span(from, to)} entirely, so neither it nor ` +
              'anything beneath it is read.',
          )
          .highlightCell([...muted], 'muted');
        return 0;
      }
      if (from <= lo && hi <= to) return countAbove(lo, hi, depth);
      const mid = (lo + hi) >> 1;
      t.line(12)
        .say(`${span(lo, hi)} straddles an edge of ${span(from, to)}, so it asks both halves.`)
        .highlightCell([...muted], 'muted');
      return query(lo, mid, depth + 1) + query(mid + 1, hi, depth + 1);
    };

    t.line(9)
      .say(
        `The question: how many of the values in ${span(from, to)} are above ${x}? The range ` +
          'breaks into whole blocks the tree already holds sorted, and each block answers with ' +
          'a binary search rather than a scan.',
      )
      .phase('query');
    report();
    const total = query(0, n - 1, 0);

    t.line(24).pointer('lo', null);
    t.highlightCell([], 'active');
    t.highlightCell([], 'compare');
    report();
    t.line(13)
      .say(
        `${plural(total, 'value')} in ${span(from, to)} ${total === 1 ? 'is' : 'are'} above ${x}. The range needed ` +
          `${plural(blocks.length, 'block')} (${blocks.join(', ')}) and ${plural(probes, 'probe')} ` +
          `altogether, against the ${plural(to - from + 1, 'value')} a plain scan would have read ` +
          '— and the gap widens as the range grows, because the block count follows log n, not n.',
      )
      .highlightCell([...counted], 'found');
    return t.finish();
  },
});
