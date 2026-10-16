import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { cleanCoins, coinSchema, generateCoins, indexLabels, type CoinInput } from './input';

const source = `function countWays(coins: number[], amount: number): number {
  const ways = new Array(amount + 1).fill(0);
  ways[0] = 1;
  for (const coin of coins) {
    for (let a = coin; a <= amount; a++) {
      ways[a] += ways[a - coin];
    }
  }
  return ways[amount];
}
`;

export const coinChangeWays = defineAlgorithm({
  id: 'coin-change-ways',
  name: 'Coin change: count ways',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·amount)', average: 'O(n·amount)', worst: 'O(n·amount)' },
    space: 'O(amount)',
  },
  tags: ['bottom-up', 'counting', 'unbounded', 'coin-by-coin'],
  source: { ts: source },
  inputSchema: coinSchema,
  generateInput: generateCoins,
  run(input: CoinInput) {
    const coins = cleanCoins(input.coins);
    const amount = input.amount;
    // One row per processed coin so the coin-by-coin outer loop is visible; the code keeps one row.
    const t = GridTracer.fromCells(
      Array.from({ length: coins.length + 1 }, () =>
        Array.from({ length: amount + 1 }, () => null),
      ),
      { rowLabels: ['none', ...coins.map((c) => `+${c}`)], colLabels: indexLabels(amount + 1) },
    );
    const ways: number[] = Array.from({ length: amount + 1 }, () => 0);
    ways[0] = 1;
    t.line(3).say('With no coins there is one way to make 0 and none to make anything else.');
    for (let a = 0; a <= amount; a++) t.setCell(0, a, a === 0 ? 1 : 0);
    t.highlightCell([[0, 0]], 'sorted');
    // The phases are the coins: one row per denomination the table is allowed to use.
    coins.forEach((coin, k) => {
      const row = k + 1;
      t.line(4)
        .say(`Now allow coin ${coin}. Amounts below ${coin} keep their counts.`)
        .phase(`coin ${coin}`);
      t.pointer('coin', [row, 0]);
      for (let a = 0; a < Math.min(coin, amount + 1); a++) t.setCell(row, a, ways[a] ?? 0);
      for (let a = coin; a <= amount; a++) {
        const without = ways[a] ?? 0;
        const using = ways[a - coin] ?? 0;
        t.line(6)
          .say(
            `ways[${a}] = ${without} (without coin ${coin}) + ways[${a - coin}] = ${using} (ending with a ${coin}) = ${without + using}.`,
          )
          .pointer('a', [row, a]);
        const sources: CellRef[] = [
          [row - 1, a],
          [row, a - coin],
        ];
        t.dependency([row, a], sources);
        ways[a] = without + using;
        t.setCell(row, a, without + using);
      }
      t.pointer('a', null);
      t.highlightCell(
        Array.from({ length: (row + 1) * (amount + 1) }, (_, k) => [
          Math.floor(k / (amount + 1)),
          k % (amount + 1),
        ]),
        'sorted',
      );
    });
    t.pointer('coin', null);
    t.line(9)
      .say(
        `${ways[amount] ?? 0} way${ways[amount] === 1 ? '' : 's'} to make ${amount} from {${coins.join(', ')}}.`,
      )
      .highlightCell([[coins.length, amount]], 'found');
    t.auxiliary('result', 'map', { amount, ways: ways[amount] ?? 0 });
    return t.finish();
  },
});
