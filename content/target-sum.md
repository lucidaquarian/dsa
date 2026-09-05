# Target sum by signs

## Intuition

Give each value a `+` or a `−` so the signed values add to a target, and count the ways. With `n` values there are `2^n` assignments to try.

No search is needed, because the question is a disguise. Let `P` be the values that keep their plus and `N` the rest. Two facts hold at once: `P − N = target`, and `P + N = total`. Add them and `2P = total + target`, so

`P = (total + target) / 2`.

Signings and subsets of sum `P` are in exact correspondence, so counting one counts the other. It is the equal-partition table, with the target handed to us rather than fixed at half.

Two checks fall out of that arithmetic, both answering with no table at all. If `total + target` is odd then `P` is not whole: flipping a value from `+` to `−` shifts the sum by twice that value, so every reachable sum keeps the parity of `total`. And if `|target| > total` nothing reaches that far, since all-plus and all-minus are the extremes.

## Pseudocode

```text
procedure TARGET-SUM(values, target)
  total := sum(values)
  if |target| > total or (total + target) is odd then return 0
  P := (total + target) / 2
  dp[0][0] := 1                          // one empty subset makes 0
  for i := 1 to n do
    for s := 0 to P do
      dp[i][s] := dp[i - 1][s]                       // skip values[i]
      if values[i] <= s then
        dp[i][s] := dp[i][s] + dp[i - 1][s - values[i]]
  return dp[n][P]
```

## Complexity

The table has `n + 1` rows and `P + 1` columns, and each cell adds two settled cells above it, so time and space are both `O(n·P)`. As `P` is at most `total`, that is pseudo-polynomial: it grows with the *size* of the numbers, not only how many. One row swept right to left reduces space to `O(P)`.

## When to use

When a two-sided choice folds into one group by an equation like the one above. The same trick turns "split into two groups differing by `d`" into a single subset-sum table.

## Pitfalls

Checking parity with `%` on a negative sum, which some languages answer negatively. Skipping the range check, which builds a table of negative width. And a 0 takes either sign without moving the total, doubling the count while adding nothing to the subset.
