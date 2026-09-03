# 0/1 knapsack: 2D table

## Intuition

There are `n` items, each with a weight and a value, and a knapsack carrying at most `cap` weight. Each item is taken once or left behind, and the goal is the maximum total value that fits. Greedy by value or density fails on small examples.

The entry `dp[i][c]` is the best value using only the first `i` items with capacity `c`. Item `i` is either skipped, giving `dp[i - 1][c]`, or taken, adding its value to `dp[i - 1][c - w]`.

On the canvas, watch each row copy the row above and then improve cells where the item fits. Following the choices back from `dp[n][cap]` reconstructs the items taken.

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

- The table has `(n + 1)·(cap + 1)` cells of constant work, giving `O(n·W)` where `W` is the capacity; no early exit, so best, average and worst coincide.
- Space is `O(n·W)` for the full table, retained so the chosen items can be reconstructed.

## When to use

- Subset selection under one additive budget where each item is taken at most once.
- When the chosen items must be listed, since the full table supports reconstruction.
- Reach for the one-row version when only the value is needed.

## Pitfalls

- Indexing `w[i]` instead of `w[i - 1]` inside row `i` shifts every item by one.
- Reading `dp[i][c - w]` from the current row allows an item twice, which is the unbounded problem.
- Fractional weights cannot index an array; scale to integers first.
