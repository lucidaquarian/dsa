# Longest palindromic subsequence

## Intuition

A palindrome reads the same forwards and backwards, so build the answer from the outside in. Look at the two ends of the window `s[i..j]`. If they carry the same character, that character can be the outermost pair of a palindrome, and the best we can do is those two plus the best palindrome hidden strictly inside. If the ends differ, they cannot both survive, so drop one of them and keep whichever choice pays better.

The recurrence is over intervals rather than prefixes, so the table fills by increasing window length: every cell reads shorter windows. Only the upper triangle is used, and the diagonal starts at 1 because a lone character is already a palindrome.

The corner cell `dp[0][n-1]` holds the length. Walking the same decisions back from that corner recovers the characters themselves: matching ends are collected in pairs, and a leftover position becomes the centre.

## Pseudocode

```text
procedure LPS(s)
  n := length(s)
  for i := 0 to n - 1 do dp[i][i] := 1
  for len := 2 to n do
    for i := 0 to n - len do
      j := i + len - 1
      if s[i] = s[j] then
        dp[i][j] := (len = 2 ? 0 : dp[i + 1][j - 1]) + 2
      else
        dp[i][j] := max(dp[i + 1][j], dp[i][j - 1])
  walk back from (0, n - 1), collecting matched ends as pairs
  return dp[0][n - 1] and the collected palindrome
```

## Complexity

- There are about `n²/2` intervals and each costs constant work, so time is `O(n²)`.
- Nothing depends on the contents of the string, so best, average and worst all agree.
- Space is `O(n²)` for the table, which the reconstruction needs; a length-only variant keeps two diagonals in `O(n)`.

## When to use

- Measuring how close a string is to a palindrome: the fewest insertions that make one is `n` minus this length.
- As the model case for interval dynamic programming, alongside matrix chain multiplication.

## Pitfalls

- Filling row by row reads cells that are still blank; order by interval length.
- The `len = 2` case has no inside window, so treat it as 0 rather than indexing across the diagonal.
- Subsequence, not substring: the characters need not be adjacent.
