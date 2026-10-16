import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { eggSchema, eggShape, generateEgg, type EggInput } from './intervalInput';

const source = `function eggDrop(eggs: number, floors: number): number {
  const dp = Array.from({ length: eggs + 1 }, () => new Array(floors + 1).fill(0));
  for (let k = 1; k <= floors; k++) dp[1][k] = k;   // one egg: walk up from the bottom
  for (let e = 2; e <= eggs; e++) {
    for (let k = 1; k <= floors; k++) {
      dp[e][k] = Infinity;
      for (let f = 1; f <= k; f++) {
        const worst = 1 + Math.max(dp[e - 1][f - 1], dp[e][k - f]);
        if (worst < dp[e][k]) dp[e][k] = worst;
      }
    }
  }
  return dp[eggs][floors];
}
`;

export const eggDrop = defineAlgorithm({
  id: 'egg-drop',
  name: 'Egg drop',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(e·k²)', average: 'O(e·k²)', worst: 'O(e·k²)' },
    space: 'O(e·k)',
  },
  tags: ['2d-table', 'minimax', 'worst-case', 'bottom-up'],
  source: { ts: source },
  inputSchema: eggSchema,
  generateInput: (seed) => generateEgg(seed),
  run(input: EggInput) {
    const { eggs, floors } = eggShape(input);
    // Rows are egg counts, columns are floor counts. Both labels are two characters, which is
    // what the grid's row-label column has room for.
    const t = GridTracer.empty(eggs, floors, {
      rowLabels: Array.from({ length: eggs }, (_, i) => `e${String(i + 1)}`),
      colLabels: Array.from({ length: floors }, (_, i) => String(i + 1)),
      fill: null,
    });
    // dp is 1-indexed on both axes; the drawn grid is the same table with the zero row and column
    // left off, since dp[0][k] and dp[e][0] are never anything but 0 and would waste the width.
    const dp = Array.from({ length: eggs + 1 }, () => Array.from({ length: floors + 1 }, () => 0));
    const filled: CellRef[] = [];

    t.line(3).say(
      `${plural(eggs, 'egg')} and ${plural(floors, 'floor')}. There is a floor above which an ` +
        `egg breaks and below which it survives, and you want the fewest drops that always find ` +
        `it — not on a lucky guess, but in the worst case. Cell [e][k] is that number for e eggs ` +
        `and k floors.`,
    );
    for (let k = 1; k <= floors; k++) {
      const row = dp[1];
      if (row) row[k] = k;
      t.setCell(0, k - 1, k);
      filled.push([0, k - 1]);
      // The phases are the egg counts: the one-egg row, then one row per extra egg, each read
      // off the row below it. The marker carries this row's own line and sentence, so scrubbing
      // to the tick lands on a step that says where it is rather than on a bare event; it sits
      // after the row's first cell rather than on the opening step, which is where the axis's
      // own left end already is. The sentence that used to carry the whole of the one-egg
      // argument is split: why the row walks up belongs here, at its start, and what it cost
      // belongs below, once the row is filled and lit.
      if (k === 1)
        t.line(3)
          .say(
            `With one egg you cannot afford to guess: break it and you learn nothing more, so ` +
              `you must walk up from the bottom one floor at a time.`,
          )
          .phase('1 egg');
    }
    t.line(3)
      .say(
        `${plural(floors, 'floor')} costs ${plural(floors, 'drop')} in the worst case, and that ` +
          `whole row is the reason the problem is interesting at all.`,
      )
      .highlightCell([...filled], 'sorted');

    for (let e = 2; e <= eggs; e++) {
      for (let k = 1; k <= floors; k++) {
        let best = Number.POSITIVE_INFINITY;
        let bestFloor = 1;
        for (let f = 1; f <= k; f++) {
          const broke = dp[e - 1]?.[f - 1] ?? 0;
          const held = dp[e]?.[k - f] ?? 0;
          const worst = 1 + Math.max(broke, held);
          if (worst < best) {
            best = worst;
            bestFloor = f;
          }
        }
        const row = dp[e];
        if (row) row[k] = best;
        const broke = dp[e - 1]?.[bestFloor - 1] ?? 0;
        const held = dp[e]?.[k - bestFloor] ?? 0;
        t.line(8).say(
          `${plural(e, 'egg')}, ${plural(k, 'floor')}: try floor ${String(bestFloor)}. If it ` +
            `breaks you are left with ${plural(e - 1, 'egg')} and ` +
            `${plural(bestFloor - 1, 'floor')} below (${String(broke)}); if it survives, ` +
            `${plural(e, 'egg')} and ${plural(k - bestFloor, 'floor')} above ` +
            `(${String(held)}). You must survive the worse of the two, so ` +
            `1 + ${String(Math.max(broke, held))} = ${String(best)}.`,
        );
        // The floor to try is a per-cell choice, not a phase; the row the cell is in is one.
        if (k === 1) t.phase(plural(e, 'egg'));
        // Only the cells that are actually drawn get an arrow. dp[e][0] and dp[0][k] are always
        // zero and are left off the grid, so a split that leans on one of them has nothing on
        // screen to point at, and an arrow to column 0 would name the wrong floor.
        const sources: CellRef[] = [];
        if (bestFloor - 1 >= 1) sources.push([e - 2, bestFloor - 2]);
        if (k - bestFloor >= 1) sources.push([e - 1, k - bestFloor - 1]);
        if (sources.length > 0) t.dependency([e - 1, k - 1], sources);
        t.setCell(e - 1, k - 1, best);
        filled.push([e - 1, k - 1]);
        // Re-emitted whole every step: a highlight replaces its style's group.
        t.highlightCell([...filled], 'sorted');
      }
    }

    const answer = dp[eggs]?.[floors] ?? 0;
    const linear = floors;
    // The fewest drops any egg count could need: a drop answers break or hold, so d drops tell
    // apart at most 2^d outcomes, and there are floors + 1 places the breaking point can sit.
    // Three eggs reach that bound at every floor count the panel allows and two eggs reach it at
    // most of them, so the closing sentence has to look before it claims a gap above it.
    let bound = 0;
    for (let reach = 1; reach <= floors; reach *= 2) bound += 1;
    const closing =
      eggs === 1
        ? `${plural(answer, 'drop')} for one egg and ${plural(floors, 'floor')}: with nothing ` +
          `held in reserve, the walk up from the bottom is the whole strategy, so the answer is ` +
          `the floor count itself.`
        : `${plural(answer, 'drop')} is enough for ${plural(eggs, 'egg')} and ` +
          `${plural(floors, 'floor')}, against ${plural(linear, 'drop')} with one egg. No number ` +
          `of eggs can manage fewer than ${plural(bound, 'drop')} — that is ` +
          `⌈log₂ ${String(floors + 1)}⌉, since a drop answers only break or hold and there ` +
          `are ${String(floors + 1)} places the breaking point could sit. ` +
          (answer === bound
            ? `Here the eggs reach that bound already: at this size the risk of breaking costs ` +
              `nothing.`
            : `Here they do not: a broken egg sends you back to walking one floor at a time, ` +
              `and that is what holds the answer above it.` +
              (eggs === 2
                ? ` With two eggs the count grows like the square root of the floors rather than ` +
                  `their logarithm.`
                : ''));
    t.line(13)
      .say(closing)
      .highlightCell([[eggs - 1, floors - 1]], 'found');
    t.auxiliary('result', 'map', {
      drops: answer,
      'with one egg': linear,
      saved: linear - answer,
    });
    return t.finish();
  },
});
