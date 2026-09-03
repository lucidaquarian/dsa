# Longest common subsequence

## Intuition

Given two strings, the longest common subsequence is the longest string that appears in both when characters may be skipped but not reordered.

Compare the last characters of the prefixes `a[0..i)` and `b[0..j)`. If they match, they belong to the LCS and the answer is one more than the LCS of both prefixes shortened by one. If they differ, the answer is the better of dropping the last character of `a` or of `b`.

On the canvas, diagonal moves mark matches; other cells take the larger of above and left. The walk-back then rebuilds the subsequence from the end.

## Pseudocode

```text
procedure LCS(a, b)
  dp[0 .. m][0 .. n] := 0
  for i := 1 to m do
    for j := 1 to n do
      if a[i - 1] = b[j - 1] then dp[i][j] := dp[i - 1][j - 1] + 1
      else dp[i][j] := max(dp[i - 1][j], dp[i][j - 1])
  walk back from (m, n): on a match prepend the character and move
  diagonally, otherwise move to the larger of up and left, going up on ties
  return the collected string
```

## Complexity

- The fill visits all `(m + 1)·(n + 1)` cells once with constant work, so time is `O(m·n)`.
- The work does not depend on string similarity, so best, average and worst are all `O(m·n)`.
- Space is `O(m·n)` for the full table, which the reconstruction needs.

## When to use

- Producing a diff or alignment where the common part must be reported.
- Reach for two rows when only the length matters.
- Reach for Hirschberg's algorithm when linear space and the subsequence are both required.

## Pitfalls

- Confusing subsequence with substring; the LCS need not be contiguous.
- The LCS is not unique; the `>=` tie-break picks one answer.
- Indexing `a[i]` instead of `a[i - 1]` is the usual off-by-one.
