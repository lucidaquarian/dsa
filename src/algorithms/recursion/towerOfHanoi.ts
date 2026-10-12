import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { GridTracer } from '@/engine/tracer';
import {
  discCount,
  generateHanoi,
  hanoiSchema,
  PEGS,
  type HanoiInput,
  type Peg,
} from './hanoiInput';

const source = `function hanoi(n: number, from: Peg, to: Peg, via: Peg): void {
  if (n === 0) return;
  hanoi(n - 1, from, via, to);
  move(from, to);
  hanoi(n - 1, via, to, from);
}
function move(from: Peg, to: Peg): void {
  const disc = from.pop();
  to.push(disc);
}
`;

export const towerOfHanoi = defineAlgorithm({
  id: 'tower-of-hanoi',
  name: 'Tower of Hanoi',
  category: 'backtracking',
  structure: 'grid',
  complexity: {
    time: { best: 'O(2ⁿ)', average: 'O(2ⁿ)', worst: 'O(2ⁿ)' },
    space: 'O(n)',
  },
  tags: ['recursion', 'divide-and-conquer', 'exponential', 'puzzle'],
  source: { ts: source },
  inputSchema: hanoiSchema,
  generateInput: (seed) => generateHanoi(seed),
  run(input: HanoiInput) {
    const n = discCount(input);
    // Three pegs side by side, one row per level, the base at the bottom. Every cell is the same
    // width, so a disc's size is its number rather than its drawn width; the narration and the
    // legality rule both read off that number.
    const t = GridTracer.empty(n, 3, {
      colLabels: [...PEGS],
      rowLabels: Array.from({ length: n }, (_, r) => `L${String(n - r)}`),
    });
    const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
    const rowOf = (height: number): number => n - height;
    // Row 0 is the top of a peg, so the smallest disc goes there and the largest on the base.
    for (let i = 0; i < n; i++) t.line(9).setCell(i, 0, i + 1);

    let moves = 0;
    let calls = 0;
    let depth = 0;
    let deepest = 0;
    const stack: string[] = [];
    const showStack = (): void => {
      t.auxiliary('calls', 'array', [...stack]);
    };

    t.line(2)
      .say(
        `${plural(n, 'disc')} on peg A, largest at the bottom. Move them all to C, one at a ` +
          `time, never putting a larger disc on a smaller one.`,
      )
      .note('setup');

    const move = (from: Peg, to: Peg): void => {
      const disc = pegs[from]?.pop();
      if (disc === undefined) return;
      const fromRow = rowOf((pegs[from]?.length ?? 0) + 1);
      t.line(8)
        .say(`Lift disc ${String(disc)} off ${PEGS[from] ?? ''}.`)
        .setCell(fromRow, from, null);
      pegs[to]?.push(disc);
      const toRow = rowOf(pegs[to]?.length ?? 1);
      t.line(9)
        .say(`Put disc ${String(disc)} on ${PEGS[to] ?? ''}.`)
        .setCell(toRow, to, disc);
      moves++;
    };

    const hanoi = (k: number, from: Peg, to: Peg, via: Peg): void => {
      calls++;
      depth++;
      deepest = Math.max(deepest, depth);
      stack.push(`${String(k)}:${PEGS[from] ?? ''}→${PEGS[to] ?? ''}`);
      if (k === 0) {
        // Silent: the empty call is about half the calls made (2ⁿ of 2ⁿ⁺¹ − 1) and none of
        // the interest, and every one of them would be a playback step.
        stack.pop();
        depth--;
        return;
      }
      t.line(3)
        .say(
          `To move ${plural(k, 'disc')} from ${PEGS[from] ?? ''} to ${PEGS[to] ?? ''}, first get ` +
            `the top ${plural(k - 1, 'disc')} out of the way onto ${PEGS[via] ?? ''}.`,
        )
        .note('descend');
      showStack();
      hanoi(k - 1, from, via, to);
      t.line(4)
        .say(
          `Disc ${String(k)} is free now. Move it to ${PEGS[to] ?? ''}, then bring the ` +
            `${plural(k - 1, 'disc')} back on top from ${PEGS[via] ?? ''}.`,
        )
        .note('move');
      move(from, to);
      hanoi(k - 1, via, to, from);
      stack.pop();
      depth--;
    };

    hanoi(n, 0, 2, 1);

    t.highlightCell([], 'active');
    t.line(4)
      .say(
        `${plural(moves, 'move')}, which is 2^${String(n)} − 1 and cannot be beaten: the largest ` +
          `disc cannot move until every other disc is stacked on the spare peg, and they all have ` +
          `to come back on top of it afterwards, so each extra disc doubles the cost and adds a ` +
          `move. The recursion never went deeper than ${plural(deepest, 'call')}.`,
      )
      .highlightCell(
        Array.from({ length: n }, (_, r) => [r, 2] as CellRef),
        'sorted',
      );
    // The recursion has fully unwound by now, so the call list has to say so rather than
    // keeping whatever was on it when the last frame was drawn.
    t.auxiliary('calls', 'array', []);
    t.auxiliary('cost', 'map', { moves, best: 2 ** n - 1, calls, depth: deepest });
    return t.finish();
  },
});
