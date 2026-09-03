# Edit distance (Levenshtein)

## Intuition

The edit distance between two strings is the fewest single-character insertions, deletions and substitutions that turn one into the other. Spell checkers, fuzzy search and DNA comparison all rely on it.

The table `dp[i][j]` holds the distance between the first `i` characters of `a` and the first `j` of `b`. If the last characters match, nothing changes and the answer is the diagonal cell. Otherwise one edit is spent and the best of three options is chosen: delete from `a` (cell above), insert into `a` (cell left) or substitute (diagonal). Row and column zero encode the cost of building a string from nothing, which is its length.

On the canvas, watch the first row and column fill with `0, 1, 2, ...`, then the interior fill row by row. Matches copy the diagonal with no increase; mismatches highlight three neighbours and take the minimum plus one. Walking back from the corner, noting which neighbour each cell came from, recovers the edits.

## Pseudocode

```text
procedure EDIT-DISTANCE(a, b)
  for i := 0 to m do dp[i][0] := i
  for j := 0 to n do dp[0][j] := j
  for i := 1 to m do
    for j := 1 to n do
      if a[i - 1] = b[j - 1] then
        dp[i][j] := dp[i - 1][j - 1]
      else
        dp[i][j] := 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
  return dp[m][n]
```

## Complexity

- Every cell of the `(m + 1)·(n + 1)` table is computed once with a constant number of comparisons, giving `O(m·n)` time.
- Identical strings still fill the whole table, so best, average and worst are all `O(m·n)`; the recurrence has no early exit.
- Space is `O(m·n)` for the full table, kept so the edits can be reconstructed; two rows suffice when only the distance is wanted.

## When to use

- Ranking spelling suggestions, approximate matching and similarity between short sequences.
- Weighted variants give each operation its own cost with the same table structure.
- Reach for Damerau–Levenshtein when adjacent transpositions should count as one edit.
- Reach for banded or bit-parallel versions when strings are long and the distance is known to be small.

## Pitfalls

- Skipping the first row and column initialisation leaves a table of zeros and a distance of zero for everything.
- Adding one on the match branch overcounts; matches are free.
- The distance is symmetric, so a result that changes when `a` and `b` are swapped signals an indexing bug.
- Substring and prefix similarity need different initialisations; this table compares whole strings.
