# 0/1 knapsack: one row

## Intuition

The two-dimensional knapsack table only ever reads the previous row, which suggests keeping one row and updating it in place. The update must not overwrite a value before it is read. Cell `c` depends on cell `c - w[i]` to its left, so processing capacities from right to left guarantees the left cell still holds the previous item's result.

Run left to right instead and `dp[c - w[i]]` would already include the current item, so the same item could be taken again. The reverse loop is exactly what turns an unbounded knapsack into a 0/1 knapsack.

On the canvas, watch the single row update from the right end down to `w[i]` for each item. Cells below `w[i]` are untouched because the item cannot fit. The choices are not stored, so the items themselves cannot be recovered afterwards.

## Pseudocode

```text
procedure KNAPSACK(w, v, cap)
  dp[0 .. cap] := 0
  for i := 0 to n - 1 do
    for c := cap down to w[i] do
      dp[c] := max(dp[c], dp[c - w[i]] + v[i])
  return dp[cap]
```

## Complexity

- Each of the `n` items scans up to `cap` capacities with constant work per cell, so time is `O(n·W)` where `W` is the capacity; no early exit, so best, average and worst are identical.
- Space is `O(W)`: one array of `cap + 1` numbers regardless of `n`.
- The inner loop stops at `w[i]`, so items heavier than the capacity cost no iterations at all.

## When to use

- When only the maximum value is required and the item count is large relative to memory.
- Subset-sum and partition problems, which are the same loop with boolean entries.
- Reach for the 2D table when the chosen items must be reconstructed.
- Reach for unbounded knapsack, which runs the inner loop forwards, when items may be reused.

## Pitfalls

- Iterating `c` upwards is the single most common bug; it silently computes the unbounded answer.
- Starting the inner loop below `w[i]` indexes `dp` at a negative position.
- Without a choice log there is no way to list which items were taken.
- Non-integer weights or capacities cannot index the array; scale them first.
