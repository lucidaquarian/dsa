import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { DAY, generateIntervals, intervalSchema, intervals, type IntervalInput } from './input';

const source = `function rooms(list: Interval[]): number {
  const starts = list.map((i) => i.start).sort((a, b) => a - b);
  const ends = list.map((i) => i.end).sort((a, b) => a - b);
  let open = 0, most = 0, s = 0, e = 0;
  while (s < starts.length) {
    if (starts[s] < ends[e]) { open++; s++; }     // an arrival: one more room in use
    else { open--; e++; }                         // a departure frees one
    most = Math.max(most, open);
  }
  return most;
}
`;

export const meetingRooms = defineAlgorithm({
  id: 'meeting-rooms',
  name: 'Minimum meeting rooms',
  category: 'greedy',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['greedy', 'sweep', 'intervals'],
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
      for (let time = item.start; time < item.end; time++) {
        const row = cells[r];
        if (row) row[time] = item.id;
      }
    });
    const t = GridTracer.fromCells(cells, {
      rowLabels: [...list.map((item) => item.id), 'in use'],
      colLabels: Array.from({ length: DAY }, (_, i) => String(i)),
    });

    const starts = list.map((item) => item.start).sort((a, b) => a - b);
    const ends = list.map((item) => item.end).sort((a, b) => a - b);

    t.line(3)
      .say(
        'The same bookings, asked a different question: how many rooms are needed at once? That ' +
          'is not about any one booking but about the busiest instant, so the intervals come ' +
          'apart — the arrivals are sorted separately from the departures, and only the times ' +
          'matter, not which booking they belonged to.',
      )
      .auxiliary('sweep', 'map', {
        arrivals: starts.join(' '),
        departures: ends.join(' '),
      });
    t.highlightCell(
      list.flatMap((item, r) =>
        Array.from({ length: item.end - item.start }, (_, i): CellRef => [r, item.start + i]),
      ),
      'muted',
    );

    // The count starts at zero everywhere; the sweep overwrites it as events arrive, and the
    // quiet times before the first booking read as 0 rather than as blanks.
    for (let time = 0; time < DAY; time++) t.setCell(rows - 1, time, 0);

    let open = 0;
    let most = 0;
    let peakAt = 0;
    let s = 0;
    let e = 0;
    /** Paint the running count across the time between this event and the next. */
    const paint = (from: number, to: number, value: number): void => {
      for (let time = from; time < Math.min(to, DAY); time++) t.setCell(rows - 1, time, value);
    };

    while (s < starts.length) {
      const nextStart = starts[s] ?? DAY;
      const nextEnd = ends[e] ?? DAY;
      const arrival = nextStart < nextEnd;
      const at = arrival ? nextStart : nextEnd;
      if (arrival) {
        open++;
        s++;
      } else {
        open--;
        e++;
      }
      const until = Math.min(starts[s] ?? DAY, ends[e] ?? DAY);
      paint(at, until, open);
      t.line(arrival ? 6 : 7)
        .say(
          arrival
            ? `An arrival at ${String(at)}: ${plural(open, 'room')} now in use.`
            : `A departure at ${String(at)} frees a room: ${plural(open, 'room')} in use. A ` +
                'booking that ends at this instant leaves the room ready for one starting now.',
        )
        .pointer('now', [rows - 1, at]);
      if (open > most) {
        most = open;
        peakAt = at;
        t.line(8)
          .say(`That is the most so far: ${plural(most, 'room')} at once.`)
          .highlightCell([[rows - 1, at]], 'active');
      }
    }
    /**
     * The sweep in the code stops at the last arrival, because the count can only fall from
     * there and the maximum is already known. The row is finished off anyway, so the picture
     * is not left half-drawn — none of these steps can change the answer.
     */
    let falling = open;
    for (; e < ends.length; e++) {
      falling--;
      paint(ends[e] ?? DAY, ends[e + 1] ?? DAY, falling);
    }

    t.pointer('now', null);
    t.highlightCell([], 'active');
    const together = list.filter((item) => item.start <= peakAt && peakAt < item.end);
    t.line(10)
      .say(
        `${plural(most, 'room')}, and the answer is settled at ${String(peakAt)}: ` +
          `${together.map((item) => item.id).join(', ')} are all running then, and no ` +
          'arrangement puts two of them in one room. Everywhere else there is slack, so nothing ' +
          'more is needed. Note that the departures were never matched to their own arrivals — ' +
          'the count is all the question needs.',
      )
      .highlightCell(
        [
          ...together.map((item): CellRef => [list.indexOf(item), peakAt]),
          [rows - 1, peakAt] as CellRef,
        ],
        'found',
      );
    t.auxiliary('result', 'map', {
      bookings: list.length,
      'rooms needed': most,
      'busiest time': peakAt,
      'at once': together.map((item) => item.id).join(' '),
    });
    return t.finish();
  },
});
