# Edit distance (Levenshtein)

## Intuition

The edit distance between two strings is the fewest single-character insertions, deletions and substitutions that turn one into the other.

The table `dp[i][j]` holds the distance between the first `i` characters of `a` and the first `j` of `b`. If the last characters match, the answer is the diagonal cell. Otherwise one edit is spent on the cheapest of delete (above), insert (left) or substitute (diagonal). Row and column zero hold the prefix lengths `i` and `j`, the cost of building a prefix from nothing.

On the canvas, watch the first row and column fill with `0, 1, 2, ...`, then the interior row by row. Matches copy the diagonal; mismatches highlight three neighbours and take the minimum plus one.

## Pseudocode

```text
procedure EDIT-DISTANCE(a, b)
  for i := 0 to m do dp[i][0] := i
  for j := 0 to n do dp[0][j] := j
  for i := 1 to m do
    for j := 1 to n do
      if a[i - 1] = b[j - 1] then dp[i][j] := dp[i - 1][j - 1]
      else dp[i][j] := 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
  return dp[m][n]
```

## Complexity

- Each of the `(m + 1)·(n + 1)` cells is computed once in constant time, giving `O(m·n)`.
- Identical strings still fill the whole table, so best, average and worst are all `O(m·n)`.
- Space is `O(m·n)` for the full table, kept for reconstructing the edits.

## When to use

- Spelling suggestions, approximate matching and similarity between short sequences.
- Reach for Damerau–Levenshtein when transpositions should count as one edit.
- Reach for two rows when only the distance is needed.

## Pitfalls

- Skipping the first row and column initialisation leaves a table of zeros.
- Adding one on the match branch overcounts; matches are free.
- The distance is symmetric; a result that changes when `a` and `b` are swapped signals an indexing bug.
