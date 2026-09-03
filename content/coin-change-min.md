# Coin change: fewest coins

## Intuition

Given coin denominations and an amount, find the smallest number of coins that sum to it, with unlimited copies of each. Greedy largest-first fails for `{1, 3, 4}` and amount `6`: greedy uses three coins, but two suffice.

The table `best[a]` holds the fewest coins for amount `a`. The last coin added was some `coin`, and the rest was an optimal solution for `a - coin`. Trying every coin and keeping the minimum gives `best[a] = 1 + min(best[a - coin])`. Amounts that cannot be formed stay at infinity.

On the canvas, watch each table cell consider every coin that fits and adopt the best. Recording the winning coin per cell lets a reconstruction pass walk backwards from `amount` to `0`, listing the coins used.

## Pseudocode

```text
procedure MIN-COINS(coins, amount)
  best[0 .. amount] := infinity
  best[0] := 0
  for a := 1 to amount do
    for each coin in coins do
      if coin <= a and best[a - coin] + 1 < best[a] then
        best[a] := best[a - coin] + 1
  if best[amount] = infinity then return -1
  return best[amount]
```

## Complexity

- The outer loop runs `amount` times and the inner loop `n` times, giving `O(n·amount)` for `n` denominations; no early exit exists, so best, average and worst coincide.
- Space is `O(amount)` for the single table row.
- Like the counting variant, this is pseudo-polynomial in the numeric value of `amount`.

## When to use

- Minimising the number of items reaching a target with unlimited reuse: change-making, fewest fixed-size jumps.
- The same table answers unbounded knapsack with `min` replaced by `max` and counts by values.
- Reach for greedy only when the denominations are known to be canonical, such as `{1, 2, 5, 10, 20, 50}`.
- Reach for breadth-first search over amounts when a shortest-path view is more natural.

## Pitfalls

- Omitting the `coin <= a` guard indexes below zero.
- A large finite sentinel instead of `Infinity` risks `sentinel + 1` being accepted as a real answer.
- The `-1` return for unreachable amounts is not a coin count; callers must check it.
- Greedy and DP agree on common currencies, hiding the bug until an unusual coin set appears.
