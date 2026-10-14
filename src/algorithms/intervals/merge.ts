import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { DAY, generateIntervals, intervalSchema, intervals, type IntervalInput } from './input';

const source = `function merge(list: Interval[]): Interval[] {
  list.sort((a, b) => a.start - b.start);         // earliest start first
  const out = [list[0]];
  for (const next of list.slice(1)) {
    const open = out[out.length - 1];
    if (next.start <= open.end) {                 // overlapping or touching
      open.end = Math.max(open.end, next.end);    // stretch the block
    } else {
      out.push(next);                             // a gap: start a new one
    }
  }
  return out;
}
`;

export const intervalMerging = defineAlgorithm({
  id: 'interval-merging',
  name: 'Merging intervals',
  category: 'greedy',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['greedy', 'sorting', 'intervals'],
  source: { ts: source },
  inputSchema: intervalSchema,
  generateInput: (seed) => generateIntervals(seed),
  run(input: IntervalInput) {
    const list = intervals(input);
    const rows = list.length + 1;
    const cells: CellValue[][] = Array.from({ length: rows }, () =>
      Array.from({ length: DAY }, () => null),
    );
    list.forEach((item, r) => {
      for (let t = item.start; t < item.end; t++) {
        const row = cells[r];
        if (row) row[t] = item.id;
      }
    });
    const t = GridTracer.fromCells(cells, {
      rowLabels: [...list.map((item) => item.id), 'busy'],
      colLabels: Array.from({ length: DAY }, (_, i) => String(i)),
    });

    const merged: { start: number; end: number }[] = [];
    const spanCells = (row: number, from: number, to: number): CellRef[] =>
      Array.from({ length: Math.max(0, to - from) }, (_, i): CellRef => [row, from + i]);

    t.line(2)
      .say(
        `${plural(list.length, 'booking')}, drawn as the times they occupy and sorted by when ` +
          'they start. Sorting is what makes one pass enough: once the starts are in order, an ' +
          'interval can only ever overlap the block being built, never one already closed.',
      )
      .highlightCell(
        list.flatMap((item, r) => spanCells(r, item.start, item.end)),
        'muted',
      );

    const first = list[0];
    if (!first) {
      t.line(9).say('Nothing to merge.').note('empty');
      t.auxiliary('result', 'map', { blocks: 0 });
      return t.finish();
    }
    merged.push({ start: first.start, end: first.end });
    t.line(3)
      .say(
        `Open the first block at ${first.id}, covering ${String(first.start)} to ${String(first.end)}.`,
      )
      .highlightCell(spanCells(0, first.start, first.end), 'active');
    for (let time = first.start; time < first.end; time++) t.setCell(rows - 1, time, 1);

    for (let i = 1; i < list.length; i++) {
      const next = list[i];
      const open = merged[merged.length - 1];
      if (!next || !open) break;
      t.line(6)
        .say(
          `${next.id} starts at ${String(next.start)}; the open block runs to ${String(open.end)}.`,
        )
        .highlightCell(spanCells(i, next.start, next.end), 'compare');

      if (next.start <= open.end) {
        const grew = next.end > open.end;
        // The threshold the code compared against, saved before the stretch overwrites it.
        // Interpolating `open.end` on both sides of the sentence reports the test as
        // `next.start <= max(open.end, next.end)`, which would merge intervals that do not
        // overlap at all; the touching case makes it plainest, where what makes the merge
        // happen is that 2 is not past 2, not that 2 is not past 7.
        const wasOpenTo = open.end;
        open.end = Math.max(open.end, next.end);
        t.line(7)
          .say(
            grew
              ? `${String(next.start)} is not past ${String(wasOpenTo)}, so they belong ` +
                  `together: stretch the block out to ${String(open.end)}.`
              : `${next.id} finishes inside the block already, so the block does not change — ` +
                  'being swallowed whole is still a merge.',
          )
          .note('merge');
        for (let time = open.start; time < open.end; time++)
          t.setCell(rows - 1, time, merged.length);
        continue;
      }
      t.line(9)
        .say(
          `${String(next.start)} is past the end of the open block, and every later booking ` +
            `starts later still — so nothing can ever join that block again. Close it and open ` +
            `a new one at ${next.id}.`,
        )
        .note('gap');
      merged.push({ start: next.start, end: next.end });
      for (let time = next.start; time < next.end; time++) t.setCell(rows - 1, time, merged.length);
    }

    t.highlightCell([], 'compare');
    t.highlightCell([], 'active');
    const busy = merged.reduce((sum, block) => sum + (block.end - block.start), 0);
    t.line(12)
      .say(
        `${plural(list.length, 'booking')} became ${plural(merged.length, 'block')}: ` +
          `${merged.map((block) => `${String(block.start)}–${String(block.end)}`).join(', ')}. ` +
          `The room is in use for ${plural(busy, 'unit')} of the ${String(DAY)} in the day.`,
      )
      .highlightCell(
        merged.flatMap((block) => spanCells(rows - 1, block.start, block.end)),
        'found',
      );
    t.auxiliary('result', 'map', {
      bookings: list.length,
      blocks: merged.length,
      spans: merged.map((block) => `${String(block.start)}–${String(block.end)}`).join(' '),
      'time in use': busy,
    });
    return t.finish();
  },
});
