# Palindrome partitioning

## Intuition

Cut a string into pieces so that every piece reads the same both ways, with as few cuts as possible. Two questions are tangled together here, and separating them is the whole method.

**First: which slices are palindromes?** Answer it for all of them at once, by increasing length. A slice is a palindrome when its end characters match *and* the slice between them already is — and that inner slice is two shorter, so the table has answered it already. Single characters qualify, so do matching pairs, and everything longer leans on a cell the previous round filled in. O(*n*²) work for O(*n*²) answers.

**Second: where do the cuts go?** Walk the string again. The fewest cuts to reach *j* is one more than the fewest to reach some earlier *i*, provided the slice from *i* to *j* is a palindrome — which is looked up, not recomputed. Position 0 costs −1 cuts, an odd-looking base case meaning the first piece is free.

The naive alternative recomputes "is this a palindrome?" inside the cut loop, repeating the same comparisons and costing O(*n*³). Splitting the work into one pass that answers a question and one that uses the answers is the pattern worth taking away.

Watch the table fill diagonally. The lower-left half stays blank: those are not shorter answers but slices that do not exist, since a slice cannot end before it starts.

## Pseudocode

```text
for len ← 1 to n
  for i ← 0 to n − len
    j ← i + len − 1
    pal[i][j] ← s[i] = s[j] and (len < 3 or pal[i+1][j−1])

cuts[0] ← −1
for j ← 1 to n
  cuts[j] ← min over i < j with pal[i][j−1] of cuts[i] + 1
```

## Complexity

O(*n*²) time and space: two nested passes over the same table, one filling it and one reading it. The naive version, testing each candidate piece as it goes, is O(*n*³).

## When to use

Whenever a segmentation problem has a per-piece predicate that is itself worth tabulating. The two-pass split applies far beyond palindromes.

## Pitfalls

Filling the palindrome table row by row instead of by length, which reads cells that are not written yet. Getting the `len < 3` guard wrong, so "aa" is judged by an empty inner slice. And returning the cut count where the piece count was wanted, or the other way round — they differ by one.
