# Longest common substring

## Intuition

This is the contiguous cousin of the longest common subsequence, and the difference is one line of the recurrence.

Define `dp[i][j]` as the length of the common run that *ends exactly* at `a[i-1]` and `b[j-1]`. If those two characters match, the run is one longer than the run ending at the previous pair, so the value comes from the diagonal. If they differ, no run can end here at all: the cell becomes 0. Nothing is carried over from the neighbours.

That single reset is the whole distinction. The subsequence table takes `max(dp[i-1][j], dp[i][j-1])` on a mismatch, so a running best flows rightwards and downwards and the corner cell holds the answer. Here the value is thrown away, the table is scattered with zeros, and the answer is not in the corner: it is the largest cell anywhere in the grid. Remembering where that maximum sat lets you slice the substring straight out of `a`, or walk back down its diagonal to read it character by character.

## Pseudocode

```text
procedure LongestCommonSubstring(a, b)
  dp[0 .. m][0 .. n] := 0
  best := 0; endI := 0
  for i := 1 to m do
    for j := 1 to n do
      if a[i - 1] != b[j - 1] then
        dp[i][j] := 0
      else
        dp[i][j] := dp[i - 1][j - 1] + 1
        if dp[i][j] > best then best := dp[i][j]; endI := i
  return a[endI - best .. endI - 1]
```

## Complexity

- Every one of the `(m + 1)·(n + 1)` cells is written once with constant work, so time is `O(m·n)` in all cases.
- Space is `O(m·n)`, but each row reads only the row above, so two rows suffice when the position of the maximum is tracked as you go. Suffix automata solve it in `O(m + n)`.

## When to use

- Plagiarism and duplicate detection, or finding the shared region of two files or genomes.
- Whenever "in a row" is meant literally and skipping characters would be cheating.

## Pitfalls

- Returning `dp[m][n]`: the answer lives wherever the maximum is, not in the corner.
- Forgetting the reset turns the table straight back into the subsequence version.
- Slicing with the wrong endpoint; `endI` is an exclusive end in the original string.
