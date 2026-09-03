import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { coinSchema, generateCoins, tableTracer, type CoinInput } from './input';

const source = `function minCoins(coins: number[], amount: number): number {
  const best = new Array(amount + 1).fill(Infinity);
  best[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const coin of coins) {
      if (coin <= a && best[a - coin] + 1 < best[a]) best[a] = best[a - coin] + 1;
    }
  }
  return best[amount] === Infinity ? -1 : best[amount];
}
`;

export const coinChangeMin = defineAlgorithm({
  id: 'coin-change-min',
  name: 'Coin change: fewest coins',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·amount)', average: 'O(n·amount)', worst: 'O(n·amount)' },
    space: 'O(amount)',
  },
  tags: ['bottom-up', 'minimisation', 'unbounded', 'reconstruction'],
  source: { ts: source },
  inputSchema: coinSchema,
  generateInput: generateCoins,
  run(input: CoinInput) {
    const coins = [...new Set(input.coins)].sort((a, b) => a - b);
    const amount = input.amount;
    const t = tableTracer(
      ['best', 'coin'],
      [
        Array.from({ length: amount + 1 }, () => null),
        Array.from({ length: amount + 1 }, () => null),
      ],
    );
    const best: number[] = Array.from({ length: amount + 1 }, () => Infinity);
    const used: number[] = Array.from({ length: amount + 1 }, () => 0);
    best[0] = 0;
    t.line(3).say('Zero coins make 0; every other amount starts unreachable (∞).').setCell(0, 0, 0);
    for (let a = 1; a <= amount; a++) t.setCell(0, a, '∞');
    t.highlightCell([[0, 0]], 'sorted');
    for (let a = 1; a <= amount; a++) {
      t.line(4).say(`Amount ${a}: try ending with each coin.`).pointer('a', [0, a]);
      for (const coin of coins) {
        if (coin > a) {
          t.line(6).say(`Coin ${coin} is larger than ${a}. Skip.`).note('skip');
          continue;
        }
        const via = (best[a - coin] ?? Infinity) + 1;
        const cur = best[a] ?? Infinity;
        t.line(6)
          .say(
            `Coin ${coin}: best[${a - coin}] + 1 = ${via === Infinity ? '∞' : via}${
              via < cur
                ? ` beats ${cur === Infinity ? '∞' : cur}`
                : ` does not beat ${cur === Infinity ? '∞' : cur}`
            }.`,
          )
          .dependency([0, a], [[0, a - coin]]);
        if (via < cur) {
          best[a] = via;
          used[a] = coin;
          t.setCell(0, a, via);
          t.setCell(1, a, coin);
        }
      }
      t.highlightCell(
        Array.from({ length: a + 1 }, (_, k) => [0, k]),
        'sorted',
      );
    }
    t.pointer('a', null);
    const result = best[amount] ?? Infinity;
    if (result === Infinity) {
      t.line(9)
        .say(`${amount} cannot be made from {${coins.join(', ')}}.`)
        .highlightCell([[0, amount]], 'error');
      t.auxiliary('result', 'map', { amount, coins: -1 });
      return t.finish();
    }
    const chain: CellRef[] = [];
    const picked: number[] = [];
    for (let a = amount; a > 0; a -= used[a] ?? 1) {
      chain.push([1, a]);
      picked.push(used[a] ?? 0);
    }
    t.line(9)
      .say(`${result} coin${result === 1 ? '' : 's'}: ${picked.join(' + ')} = ${amount}.`)
      .highlightCell([[0, amount]], 'found');
    t.pathCell(chain);
    t.auxiliary('result', 'map', { amount, coins: result, picked });
    return t.finish();
  },
});
