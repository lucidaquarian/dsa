# Shortest common supersequence

## Intuition

The shortest common supersequence is the shortest string holding both inputs as subsequences: a merge that interleaves them without reordering either.

It is the longest common subsequence read the other way up. Writing the two strings end to end always works and costs `m + n`. Every shared character can be written once instead of twice, and the largest set shareable in order is exactly the LCS. So the answer has length `m + n − LCS(a, b)`: the supersequence keeps everything the subsequence problem throws away, and pays once for what it keeps.

The table follows. Merging a prefix with nothing copies it, so the border counts characters. If the two current characters agree, one written character serves both, costing one above the diagonal; if not, one goes in alone, costing one above the cheaper neighbour.

## Pseudocode

```text
procedure SCS(a, b)
  for i := 0 to m do dp[i][0] := i
  for j := 0 to n do dp[0][j] := j
  for i := 1 to m do
    for j := 1 to n do
      if a[i - 1] = b[j - 1] then dp[i][j] := dp[i - 1][j - 1] + 1
      else dp[i][j] := 1 + min(dp[i - 1][j], dp[i][j - 1])
  i := m; j := n
  while i > 0 and j > 0 do
    if a[i - 1] = b[j - 1] then prepend a[i - 1]; i--; j--
    else if dp[i - 1][j] <= dp[i][j - 1] then prepend a[i - 1]; i--
    else prepend b[j - 1]; j--
  prepend what remains of a, then of b
```

## Complexity

- Every one of the `(m + 1)·(n + 1)` cells is filled once with constant work, so time is `O(m·n)` in all cases.
- The walk back costs at most `m + n` steps, which the fill dominates.
- Space is `O(m·n)`, all of which the reconstruction needs; for the length alone, compute the LCS in two rows.

## When to use

- Merging two edit histories, or two versions of a sequence, preserving both orders.
- Whenever the LCS is already computed and its complement is wanted.

## Pitfalls

- Writing a shared character twice, which quietly returns the concatenation.
- Forgetting to drain the leftover tail once one string runs out.
- Assuming the answer is unique: ties give several merges of equal length.
