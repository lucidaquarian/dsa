import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { fractionalSchema, generateFractional, knapsackItems, type KnapsackInput } from './input';

const source = `function fractional(items: Item[], capacity: number): number {
  items.sort((a, b) => b.value / b.weight - a.value / a.weight);   // best rate first
  let taken = 0;
  for (const item of items) {
    if (item.weight <= capacity) {
      taken += item.value;                        // the whole item fits
      capacity -= item.weight;
    } else {
      taken += item.value * (capacity / item.weight);   // fill the rest with a fraction
      break;
    }
  }
  return taken;
}
`;

export const fractionalKnapsack = defineAlgorithm({
  id: 'fractional-knapsack',
  name: 'Fractional knapsack',
  category: 'greedy',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(1)',
  },
  tags: ['greedy', 'exchange-argument', 'ratio'],
  source: { ts: source },
  inputSchema: fractionalSchema,
  generateInput: (seed) => generateFractional(seed),
  run(input: KnapsackInput) {
    const items = knapsackItems(input)
      .map((item, i) => ({ ...item, id: String.fromCharCode(65 + i) }))
      .sort((a, b) => b.value / b.weight - a.value / a.weight);
    const capacity = Math.max(1, Math.round(input.capacity));
    const round = (value: number): number => Math.round(value * 100) / 100;

    const cells: CellValue[][] = [
      items.map((item) => item.weight),
      items.map((item) => item.value),
      items.map((item) => round(item.value / item.weight)),
      items.map(() => null),
    ];
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['weight', 'value', 'per unit', 'taken'],
      colLabels: items.map((item) => item.id),
    });

    let left = capacity;
    let worth = 0;
    // Highlights replace per style, so the cells taken whole are re-marked as a set each time.
    const whole: CellRef[] = [];
    const skipped: CellRef[] = [];
    const show = (): void => {
      t.auxiliary('load', 'map', {
        'capacity left': round(left),
        'value carried': round(worth),
      });
    };

    t.line(2)
      .say(
        `Items can be cut, so the only thing that matters is value per unit of weight — the ` +
          'third row. Sorted by that, the load fills itself: take the best rate until it runs ' +
          'out, then the next, and cut the last one to fit exactly.',
      )
      .highlightCell(
        items.map((_, i): CellRef => [2, i]),
        'compare',
      );
    show();

    let cutAt = -1;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) break;
      if (item.weight <= left) {
        left -= item.weight;
        worth += item.value;
        t.line(6)
          .say(
            `${item.id} weighs ${String(item.weight)} and ${String(left + item.weight)} of ` +
              `capacity remains, so all of it goes in: ${String(item.value)} more value.`,
          )
          .setCell(3, i, 1);
        whole.push([3, i]);
        t.highlightCell(whole, 'found');
        show();
        continue;
      }
      const fraction = left / item.weight;
      worth += item.value * fraction;
      cutAt = i;
      t.line(9)
        .say(
          `${item.id} weighs ${String(item.weight)} and only ${String(round(left))} fits, so ` +
            `take ${String(Math.round(fraction * 100))}% of it — worth ` +
            `${String(round(item.value * fraction))}. The bag is now exactly full.`,
        )
        // Written as a fraction rather than a decimal: two places would misstate the load by
        // half a unit of weight on a heavy item, and the row is supposed to add up.
        .setCell(3, i, `${String(round(left))}/${String(item.weight)}`);
      t.highlightCell([[3, i]], 'active');
      left = 0;
      show();
      // Line 10 of the listing: the loop ends at the cut. Nothing after it is examined, so
      // nothing after it gets a step of its own.
      break;
    }

    // Said once, at the `break`, rather than once per item at the loop header: the listing
    // never returns to that header, so a per-item refusal there is work the reader cannot see.
    const behind = cutAt === -1 ? [] : items.slice(cutAt + 1);
    if (behind.length > 0) {
      const names = behind.map((item) => item.id).join(', ');
      t.line(10).say(
        `With the bag full the loop breaks, so ${names} ` +
          `${behind.length > 1 ? 'are' : 'is'} left behind without being looked at.`,
      );
      for (let k = 0; k < behind.length; k++) {
        t.setCell(3, cutAt + 1 + k, 0);
        skipped.push([3, cutAt + 1 + k]);
      }
      t.highlightCell(skipped, 'muted');
    }

    // The rate row was marked to say what the sort is on; the closing frame is about the load.
    t.highlightCell([], 'compare');
    t.line(13)
      .say(
        cutAt === -1
          ? `Everything fitted, so the answer is the whole collection: ${String(round(worth))}.`
          : `Value ${String(round(worth))} in a bag of ${String(capacity)}. No other load beats ` +
              'it: every unit of space holds the best rate still available, so swapping any part ' +
              'of it for something left behind can only trade a better rate for a worse one.',
      )
      .auxiliary('result', 'map', {
        'value carried': round(worth),
        capacity,
        'items whole': items.filter((_, i) => i < (cutAt === -1 ? items.length : cutAt)).length,
        'item cut': cutAt === -1 ? '—' : (items[cutAt]?.id ?? '—'),
      });
    return t.finish();
  },
});
