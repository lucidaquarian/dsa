import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { indexLabels } from './input';
import { generateRod, rodSchema, type RodInput } from './subsetInput';

const source = `function rodCutting(price: number[], n: number): number {
  const best = new Array(n + 1).fill(0);
  const cut = new Array(n + 1).fill(0);
  for (let len = 1; len <= n; len++) {
    for (let piece = 1; piece <= Math.min(len, price.length); piece++) {
      const value = price[piece - 1] + best[len - piece];
      if (value > best[len]) { best[len] = value; cut[len] = piece; }
    }
  }
  const pieces: number[] = [];
  for (let len = n; len > 0; len -= cut[len]) pieces.push(cut[len]);
  return best[n];
}
`;

export const rodCutting = defineAlgorithm({
  id: 'rod-cutting',
  name: 'Rod cutting',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·k)', average: 'O(n·k)', worst: 'O(n·k)' },
    space: 'O(n)',
  },
  tags: ['bottom-up', 'unbounded', '1d-table', 'reconstruction'],
  source: { ts: source },
  inputSchema: rodSchema,
  generateInput: generateRod,
  run(input: RodInput) {
    const prices = input.prices;
    const k = prices.length;
    const n = input.length;
    const t = GridTracer.fromCells(
      Array.from({ length: 2 }, () => Array.from({ length: n + 1 }, () => null)),
      { rowLabels: ['best', 'cut'], colLabels: indexLabels(n + 1) },
    );
    const best: number[] = Array.from({ length: n + 1 }, () => 0);
    const cut: number[] = Array.from({ length: n + 1 }, () => 0);
    let tried = 0;

    t.line(2)
      .say(
        `Prices per length: ${prices.map((p, i) => `${i + 1} sells for ${p}`).join(', ')}. A rod of length 0 is worth 0, and there is nothing to cut off it.`,
      )
      .setCell(0, 0, 0);
    t.setCell(1, 0, 0);
    const done: CellRef[] = [
      [0, 0],
      [1, 0],
    ];
    t.line(3)
      .say(
        'The second row records only the first piece taken off each length. That one number is enough to replay the whole plan afterwards.',
      )
      .highlightCell(done, 'visited');

    // One phase per rod length: each length is priced from the shorter rods already in the table,
    // so the axis names the length being worked on rather than the step reached.
    for (let len = 1; len <= n; len++) {
      const limit = Math.min(len, k);
      t.line(4)
        .say(
          `A rod of length ${len}. Every plan starts by cutting off a first piece, and there ${limit === 1 ? 'is' : 'are'} only ${plural(limit, 'length')} it could be. Whatever is left is a shorter rod, already solved.`,
        )
        .phase(`len ${String(len)}`);
      t.pointer('len', [0, len]);
      for (let piece = 1; piece <= limit; piece++) {
        const price = prices[piece - 1] ?? 0;
        const rest = best[len - piece] ?? 0;
        const value = price + rest;
        tried++;
        t.line(6)
          .say(
            `First piece ${piece} sells for ${price}; the remaining ${len - piece} is already worth ${rest}. That plan makes ${value}.`,
          )
          .dependency([0, len], [[0, len - piece]]);
        if (value > (best[len] ?? 0)) {
          best[len] = value;
          cut[len] = piece;
          t.line(7)
            .say(
              `${value} beats everything tried so far, so length ${len} keeps first piece ${piece}.`,
            )
            // The verdict keeps the winning plan's arrow up rather than writing the cut row here.
            // Writing it here would be a change to what the page does, which a pass that only
            // labels phases has no business making: the cut row is filled at the end of the round
            // below, after the `best` cell it explains, and a mid-round write would both invert
            // that order and make the end-of-round write a step in which nothing changes. The
            // arrow is transient — it is read from the event, not the snapshot — so the table
            // itself is untouched and the trace keeps the shape it had before the labels.
            .dependency([0, len], [[0, len - piece]]);
        }
      }
      t.setCell(0, len, best[len] ?? 0);
      t.setCell(1, len, cut[len] ?? 0);
      done.push([0, len], [1, len]);
      t.highlightCell(done, 'visited');
    }
    t.pointer('len', null);

    const total = best[n] ?? 0;
    const whole = n <= k ? (prices[n - 1] ?? 0) : 0;
    const path: CellRef[] = [[0, n]];
    t.line(10)
      .say(
        `Best revenue for the whole rod: ${total}${n <= k ? `, against ${whole} for selling it uncut` : ''}. Now read the cut row backwards to recover the pieces.`,
      )
      .pathCell(path);
    const pieces: number[] = [];
    let len = n;
    while (len > 0) {
      const piece = cut[len] ?? 0;
      if (piece <= 0) break;
      pieces.push(piece);
      len -= piece;
      path.push([0, len]);
      t.line(11)
        .say(
          `From length ${len + piece}, cut off a piece of ${piece}, worth ${prices[piece - 1] ?? 0}, leaving ${len}.`,
        )
        .pathCell(path);
    }
    t.line(12)
      .say(
        pieces.length === 0
          ? `The rod has length 0, so there is nothing to sell.`
          : `${plural(pieces.length, 'piece')}: ${pieces.join(' + ')} = ${n}, selling for ${total}.`,
      )
      .highlightCell([[0, n]], 'found');
    t.auxiliary('result', 'map', { revenue: total, pieces, 'plans tried': tried });
    return t.finish();
  },
});
