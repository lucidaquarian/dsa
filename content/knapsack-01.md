# 0/1 knapsack: 2D table

## Intuition

There are `n` items, each with a weight and a value, and a knapsack carrying at most `cap` weight. Each item is taken once or left behind, and the goal is the maximum total value that fits. Trying every subset is exponential, and greedy by value or by density fails on small examples.

The entry `dp[i][c]` is the best value using only the first `i` items with capacity `c`. Item `i` is either skipped, giving `dp[i - 1][c]`, or taken, adding its value to the best result for the remaining capacity, `dp[i - 1][c - w]`. Row `i` depends only on row `i - 1`, so filling top to bottom always has what it needs.

On the canvas, watch each row copy the row above and then improve cells where the item fits. The two highlighted sources sit in the previous row, one directly above and one shifted left by the item's weight. Following the choices back from `dp[n][cap]` reconstructs the items taken.

## Pseudocode

```text
procedure KNAPSACK(w, v, cap)
  dp[0 .. n][0 .. cap] := 0
  for i := 1 to n do
    for c := 0 to cap do
      dp[i][c] := dp[i - 1][c]
      if w[i - 1] <= c then
        dp[i][c] := max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1])
  return dp[n][cap]
```

## Complexity

- The table has `(n + 1)·(cap + 1)` cells of constant work, giving `O(n·W)` where `W` is the capacity; there is no early exit, so best, average and worst coincide.
- Space is `O(n·W)` for the full table, retained so the chosen items can be reconstructed.
- The bound is pseudo-polynomial: doubling the number of bits in `W` squares the running time.

## When to use

- Subset selection under one additive budget where each item is taken at most once.
- When the chosen items must be listed, since the full table supports reconstruction.
- Reach for the one-row version when only the value is needed and memory matters.
- Reach for meet-in-the-middle when weights are huge but `n` is small.

## Pitfalls

- Indexing `w[i]` instead of `w[i - 1]` inside row `i` shifts every item by one.
- Reading `dp[i][c - w]` from the current row instead of the previous one allows an item twice, which is the unbounded problem.
- Fractional weights cannot index an array; scale to integers first.
- The table shows that a heavy, high-value item can be worth skipping when two lighter ones fit together.
