# Unbounded knapsack

## Intuition

The unbounded knapsack has the same items and capacity as the 0/1 version, but each item may be taken any number of times. Trying every count of every item is hopeless, yet the optimal structure is simple: the last item added to a full knapsack leaves a smaller knapsack that must itself be packed optimally.

The table `dp[c]` holds the best value for capacity at most `c`. For each capacity, every item that fits is tried as the last one added, reading `dp[c - w[i]]` from the same array. That cell may already include copies of the same item, so unlimited reuse falls out naturally. This is the fewest-coins table with `min` replaced by `max` and counts replaced by values.

On the canvas, watch each capacity cell consider every item and keep the best. Recording the winning item per cell allows a reconstruction pass that walks from `cap` down to zero, subtracting one weight at a time and listing the copies used.

## Pseudocode

```text
procedure UNBOUNDED(w, v, cap)
  dp[0 .. cap] := 0
  for c := 1 to cap do
    for i := 0 to n - 1 do
      if w[i] <= c then
        dp[c] := max(dp[c], dp[c - w[i]] + v[i])
  return dp[cap]
```

## Complexity

- The outer loop runs `cap` times and the inner loop `n` times, giving `O(n·W)` where `W` is the capacity; the guard skips arithmetic but not iterations, so best, average and worst match.
- Space is `O(W)` for the single row; no previous row is needed because reuse is allowed.
- Swapping the loops (items outside, capacities ascending inside) gives the same result and bounds.

## When to use

- Rod cutting, cutting stock and resource allocation where each option can be repeated.
- Maximising value with unlimited supply, the mirror image of fewest-coins change-making.
- Reach for 0/1 knapsack when each item is available once; its inner loop must run backwards.
- Reach for bounded knapsack with binary splitting when each item has a specific limited count.

## Pitfalls

- Both this and the one-row 0/1 knapsack use one array; the direction of the capacity loop decides whether reuse is allowed.
- Omitting the `w[i] <= c` guard indexes below zero.
- An item with weight zero and positive value makes the answer unbounded; weights must be positive.
- `dp[c]` is for capacity at most `c`, not exactly `c`, because `dp[0] = 0` and smaller fills are always allowed.
