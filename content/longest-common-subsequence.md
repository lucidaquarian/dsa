# Longest common subsequence

## Intuition

Given two strings, the longest common subsequence is the longest string that appears in both when characters may be skipped but not reordered. It underlies `diff` tools, merges and biological sequence comparison.

Compare the last characters of the prefixes `a[0..i)` and `b[0..j)`. If they match, they belong to the LCS and the answer is one more than the LCS of both prefixes shortened by one. If they differ, at least one is not in the LCS, so the answer is the better of dropping the last character of `a` or of `b`. Row and column zero stay at zero.

On the canvas, watch the table fill row by row: diagonal moves mark matches, other cells take the larger of above and left. The second phase walks back from the bottom-right corner, following diagonals on matches and the larger neighbour otherwise, building the subsequence from the end.

## Pseudocode

```text
procedure LCS(a, b)
  dp[0 .. m][0 .. n] := 0
  for i := 1 to m do
    for j := 1 to n do
      if a[i - 1] = b[j - 1] then dp[i][j] := dp[i - 1][j - 1] + 1
      else dp[i][j] := max(dp[i - 1][j], dp[i][j - 1])
  i := m, j := n, out := ""
  while i > 0 and j > 0 do
    if a[i - 1] = b[j - 1] then prepend a[i - 1] to out; i--; j--
    else if dp[i - 1][j] >= dp[i][j - 1] then i--
    else j--
  return out
```

## Complexity

- The fill visits all `(m + 1)·(n + 1)` cells once with constant work, so time is `O(m·n)`; the walk-back takes at most `m + n` steps and is dominated by the fill.
- The work does not depend on how similar the strings are, so best, average and worst are all `O(m·n)`.
- Space is `O(m·n)` for the full table, which the reconstruction needs; the length alone fits in two rows.

## When to use

- Producing a diff or alignment where the common part must be reported.
- The foundation for edit distance, shortest common supersequence and three-way merges.
- Reach for the two-row version when only the length is needed.
- Reach for Hirschberg's algorithm when the strings are long and the subsequence is still required in linear space.

## Pitfalls

- Confusing subsequence with substring; the LCS need not be contiguous.
- The LCS is not unique; the `>=` tie-break picks one answer and a different tie-break gives another valid one.
- Indexing `a[i]` instead of `a[i - 1]` when rows are offset by one is the usual off-by-one.
- The table grows quadratically, so two strings of `10⁵` characters exceed practical memory.
