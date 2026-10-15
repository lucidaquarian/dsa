import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { GridTracer } from '@/engine/tracer';
import {
  activitySchema,
  DAY,
  generateActivities,
  greedyPick,
  intervals,
  orderBy,
  type ActivityInput,
  type Interval,
} from './input';

const source = `function activitySelection(a: Activity[]): Activity[] {
  a.sort((x, y) => x.end - y.end);
  const taken: Activity[] = [];
  let free = 0;
  for (const item of a) {
    if (item.start >= free) {
      taken.push(item);
      free = item.end;
    }
  }
  return taken;
}
`;

export const activitySelection = defineAlgorithm({
  id: 'activity-selection',
  name: 'Activity selection',
  category: 'greedy',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['greedy', 'intervals', 'scheduling', 'exchange-argument'],
  source: { ts: source },
  inputSchema: activitySchema,
  generateInput: (seed) => generateActivities(seed),
  run(input: ActivityInput) {
    const list = intervals(input);
    const n = list.length;
    // One row per activity, one column per hour: the timetable itself is the drawing, and a
    // chosen set is a set of rows that never share a column.
    const t = GridTracer.empty(n, DAY, {
      rowLabels: list.map((item) => item.id),
      colLabels: Array.from({ length: DAY }, (_, h) => String(h)),
    });
    const rowOf = new Map(list.map((item, i) => [item.id, i]));
    const cellsOf = (item: Interval): CellRef[] => {
      const row = rowOf.get(item.id) ?? 0;
      const out: CellRef[] = [];
      for (let h = item.start; h < item.end; h++) out.push([row, h]);
      return out;
    };
    for (const item of list) {
      for (const [row, col] of cellsOf(item)) {
        t.line(3).setCell(row, col, item.id);
      }
    }

    const sorted = orderBy('earliest finish', list);
    t.line(2)
      .say(
        `${plural(n, 'activity', 'activities')}, in order of when they finish: ` +
          `${sorted.map((item) => `${item.id} (${String(item.end)})`).join(', ')}. ` +
          `Finishing early is what leaves the most room for whatever comes next.`,
      )
      .note('sorted');

    const taken: Interval[] = [];
    const rejected: Interval[] = [];
    let free = 0;
    for (const item of sorted) {
      t.line(6)
        .say(
          `${item.id} runs ${String(item.start)}–${String(item.end)}. ` +
            `The room is free from ${String(free)}.`,
        )
        .highlightCell(cellsOf(item), 'compare');
      if (item.start >= free) {
        // The sentence reports the test that was just passed, so it needs the finish time the
        // room was free from before this activity claimed it.
        const wasFree = free;
        taken.push(item);
        free = item.end;
        t.line(8)
          .say(
            `${String(item.start)} is not before ${String(wasFree)}, so take ${item.id}. Free again from ${String(free)}.`,
          )
          .highlightCell(taken.flatMap(cellsOf), 'found');
      } else {
        rejected.push(item);
        t.line(6)
          .say(
            `${item.id} starts at ${String(item.start)}, before ${String(free)}. It clashes; skip it.`,
          )
          .highlightCell(rejected.flatMap(cellsOf), 'muted');
      }
    }

    t.highlightCell([], 'compare');
    const byStart = greedyPick('earliest start', list);
    const byLength = greedyPick('shortest first', list);
    // `generateActivities` keeps only a draw where both rival rules come in strictly worse, but a
    // typed-in timetable need not: a day of activities that never overlap is taken whole by all
    // three keys. So the verdict is counted off the three runs rather than asserted. Equal counts
    // are not the same set: on most tying timetables at least one key picks different activities,
    // so the tie branch claims the count and nothing more.
    const fellShort = [byStart.length, byLength.length].filter((k) => k < taken.length).length;
    t.line(11)
      .say(
        `${plural(taken.length, 'activity', 'activities')}: ${taken.map((i) => i.id).join(', ')}, ` +
          `and no set of ${plural(taken.length + 1, 'activity', 'activities')} fits. ` +
          `Taking whatever starts first would have got ${String(byStart.length)}; taking the ` +
          `shortest first, ${String(byLength.length)}. ` +
          (fellShort === 2
            ? 'Same greed, different key, worse answer.'
            : fellShort === 1
              ? 'Same greed, different key: one of the two matched it here and the other fell ' +
                'short. Which of them falls short depends on the timetable.'
              : 'Same greed, different key, same count. All three reach it on this timetable, ' +
                'though not necessarily by picking the same activities, which is a fact about ' +
                'the timetable and not about the keys.'),
      )
      .pathCell(taken.flatMap(cellsOf));
    t.auxiliary('picked', 'map', {
      'earliest finish': taken.length,
      'earliest start': byStart.length,
      'shortest first': byLength.length,
    });
    return t.finish();
  },
});
