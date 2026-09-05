# Longest common prefix array (Kasai's algorithm)

## Intuition

A suffix array gives the order of the suffixes; the LCP array gives how *close* neighbours are. lcp[r] is how many characters the suffix at rank r shares with the one at rank r + 1, and together they carry nearly everything a suffix tree does.

Working it out pair by pair is easy and quadratic: each comparison runs until the two differ, which on repetitive text is a long way.

Kasai gets all of them in one pass by walking the suffixes in *text* order rather than sorted order. Suppose suffix i shares k characters with its neighbour below. Suffix i + 1 is suffix i without its first character, so that shared stretch survives one shorter — and is still shared with something at or below i + 1's own neighbour. The overlap for i + 1 is at least k − 1, so start its comparison there.

That bound is the proof of linearity. The carried value falls by one per step and rises only when a comparison succeeds, so over n steps it can fall at most n times and therefore rise at most n times: about 2n comparisons for the whole array, whatever the text.

## Pseudocode

```text
procedure KASAI(s, sa)
  rank[sa[r]] ← r for every r
  k ← 0                          // carried from the previous suffix
  for i ← 0 to n − 1             // text order, not sorted order
    if rank[i] = n − 1 then k ← 0; continue
    j ← sa[rank[i] + 1]          // the neighbour below
    while s[i + k] = s[j + k] do k ← k + 1
    lcp[rank[i]] ← k
    if k > 0 then k ← k − 1      // dropping a character costs one
  return lcp
```

## Complexity

O(n) time and space, given the suffix array. The rank array is its inverse permutation and costs one pass.

## When to use

Anywhere a suffix array is in hand: the longest repeated substring is the largest entry, the count of distinct substrings follows from the sum, and range-minimum queries answer the common prefix of *any* two suffixes.

## Pitfalls

The last suffix in sorted order has no neighbour below, so reset the carry there rather than read past the end. And which index the array is written against matters: r against r + 1 is one convention, r − 1 against r another, and mixing them shifts everything by one.
