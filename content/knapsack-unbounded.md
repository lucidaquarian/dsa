# Unbounded knapsack

## Intuition

The unbounded knapsack has the same items and capacity as the 0/1 version, but each item may be taken any number of times. The last item added to a full knapsack leaves a smaller knapsack that must itself be packed optimally.

The table `dp[c]` holds the best value for capacity at most `c`. For each capacity, every item that fits is tried as the last one added, reading `dp[c - w[i]]` from the same array. That cell may already contain the same item, so reuse falls out naturally.

On the canvas, watch each capacity cell consider every item and keep the best. Recording the winning item per cell allows a reconstruction pass from `cap` down to zero, listing the copies used.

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

## When to use

- Rod cutting, cutting stock and resource allocation where each option can be repeated.
- Reach for 0/1 knapsack when each item is available once; its one-row version must run the capacity loop backwards.
- Reach for bounded knapsack with binary splitting when each item has a limited count.

## Pitfalls

- This and the one-row 0/1 knapsack both use one array; the direction of the capacity loop decides whether reuse is allowed.
- Omitting the `w[i] <= c` guard indexes below zero.
- An item with weight zero and positive value has no finite optimum; this code silently adds its value once per capacity instead of reporting that.
