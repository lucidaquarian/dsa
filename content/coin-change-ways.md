# Coin change: count ways

## Intuition

Given coin denominations and a target amount, count the distinct multisets of coins that sum to it. Order does not matter, so `1 + 2` and `2 + 1` are one way, and each coin may be used any number of times.

The table `ways[a]` counts combinations that make amount `a`. What keeps order out of the count is the loop nesting: coins outside, amounts inside. After the first coin, the table counts combinations using only that coin; each later coin adds the combinations that use it at least once. Every combination is built in one canonical coin order, so nothing is double counted.

On the canvas, watch the whole row update once per coin. The inner loop reads `ways[a - coin]`, which already includes the current coin, which is what permits unlimited copies.

## Pseudocode

```text
procedure COUNT-WAYS(coins, amount)
  ways[0 .. amount] := 0
  ways[0] := 1
  for each coin in coins do
    for a := coin to amount do
      ways[a] := ways[a] + ways[a - coin]
  return ways[amount]
```

## Complexity

- The outer loop runs once per coin and the inner loop up to `amount` times, giving `O(n·amount)` for `n` denominations; there is no early exit, so best, average and worst match.
- Space is `O(amount)`: one row updated in place, because each coin only reads cells at smaller amounts in the same row.
- The bound is pseudo-polynomial: it scales with the numeric value of `amount`, not its number of digits.

## When to use

- Counting unordered combinations with unlimited reuse: coins, partitions into given part sizes.
- Swap the loop nesting (amounts outside, coins inside) to count ordered sequences instead.
- Reach for the fewest-coins variant when the question is a minimum count rather than a number of ways.
- For huge amounts and few coins, generating functions may be faster.

## Pitfalls

- Reversing the loop nesting counts permutations, and the visualisation shows very different final numbers.
- `ways[0] = 1` is essential; without it every cell stays zero.
- Counts grow fast and overflow safe integers for large amounts or many small coins.
- A coin of value `0` starts the inner loop at `0` and the counts diverge; denominations must be positive.
