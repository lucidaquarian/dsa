import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import {
  fewestCoins,
  fewestCoinsPicked,
  generateGreedyCoins,
  greedyCoinSchema,
  sortedCoins,
  type CoinsInput,
} from './input';

const source = `function greedyChange(coins: number[], amount: number): number[] {
  const picked: number[] = [];
  for (const coin of [...coins].sort((a, b) => b - a)) {
    while (coin <= amount) {                      // take it while it still fits
      picked.push(coin);
      amount -= coin;
    }
  }
  return amount === 0 ? picked : [];              // a remainder means greedy got stuck
}
`;

export const coinChangeGreedy = defineAlgorithm({
  id: 'coin-change-greedy',
  name: 'Coin change: greedy against the table',
  category: 'greedy',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n + amount)', worst: 'O(n log n + amount)' },
    space: 'O(1)',
  },
  tags: ['greedy', 'counterexample', 'contrast'],
  source: { ts: source },
  inputSchema: greedyCoinSchema,
  generateInput: (seed) => generateGreedyCoins(seed),
  run(input: CoinsInput) {
    const coins = sortedCoins(input.coins);
    const amount = Math.max(0, Math.round(input.amount));
    const t = ArrayTracer.fromValues(coins);
    const picked: number[] = [];
    let left = amount;

    const show = (): void => {
      t.auxiliary('greedy', 'map', {
        'still to pay': left,
        taken: picked.length === 0 ? '—' : picked.join(' + '),
        'coins used': picked.length,
      });
    };

    t.line(3)
      .say(
        `Pay ${String(amount)} with as few coins as possible. The greedy rule is to take the ` +
          'largest coin that still fits, over and over, and it is right often enough to look ' +
          'like a theorem — with the coins most countries actually mint, it always is.',
      )
      .highlight([0], 'active');
    show();

    for (let i = 0; i < coins.length; i++) {
      const coin = coins[i] ?? 0;
      // One turn of this loop is one denomination, and that is the phase: the reader's position
      // in the run is which coin is being spent, not which of its copies. The highlight follows
      // the note rather than riding on it, because a note is an event of its own — the sentence
      // stays on screen for both steps.
      t.line(3)
        .say(`Largest coin not yet exhausted: ${String(coin)}.`)
        .phase(`coin ${String(coin)}`);
      t.highlight([i], 'active');
      if (coin > left) {
        t.line(4)
          .say(`${String(coin)} is more than the ${String(left)} still owed. Move on.`)
          .highlight([i], 'muted');
        continue;
      }
      while (coin <= left) {
        left -= coin;
        picked.push(coin);
        t.line(5)
          .say(`Take ${String(coin)}; ${String(left)} left to pay.`)
          .highlight([i], 'found');
        show();
      }
    }

    t.highlight([], 'active');
    t.highlight([], 'muted');
    // The coins actually spent stay marked: the closing frame is about what greedy paid with.
    const spentAt = coins.map((coin, i) => (picked.includes(coin) ? i : -1)).filter((i) => i >= 0);
    const fewest = fewestCoins(coins, amount);
    const optimal = fewestCoinsPicked(coins, amount);

    if (left > 0) {
      t.line(9)
        .say(
          `Greedy is stuck with ${String(left)} still owed and no coin small enough. ` +
            (fewest === null
              ? `No combination pays ${String(amount)} exactly, so nothing was missed.`
              : // Each coin's `while` runs until the coin is larger than what is left, and `left`
                // only falls, so a remainder here is below every denomination: greedy never had
                // small change to spend early, and the order it took the big coins in is the
                // whole of what went wrong.
                `And yet ${plural(fewest, 'coin')} would have done it. The amount is payable; ` +
                'taking the largest coin that fit, over and over, is what left a remainder ' +
                'below every coin in the set.'),
        )
        .auxiliary('result', 'map', {
          'greedy paid': false,
          'fewest possible': fewest ?? '—',
          optimal: optimal.length === 0 ? '—' : optimal.join(' + '),
        });
      return t.finish();
    }

    const beaten = fewest !== null && fewest < picked.length;
    t.line(9)
      .say(
        beaten
          ? `Greedy paid with ${plural(picked.length, 'coin')} — but ${optimal.join(' + ')} pays ` +
              `the same ${String(amount)} with ${plural(fewest ?? 0, 'coin')}. Taking the biggest ` +
              'coin first left a remainder that needed more small ones than skipping it would have.'
          : `Greedy paid with ${plural(picked.length, 'coin')}, and the table agrees that is the ` +
              'fewest possible. That is a fact about these particular coins, not about the rule: ' +
              'change the set and the same rule can lose.',
      )
      .highlight(spentAt, 'found');
    t.auxiliary('result', 'map', {
      'greedy coins': picked.length,
      'fewest possible': fewest ?? '—',
      'greedy optimal': !beaten,
      'a shorter way': beaten ? optimal.join(' + ') : '—',
    });
    return t.finish();
  },
});
