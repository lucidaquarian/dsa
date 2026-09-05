# Longest repeated substring

## Intuition

A substring occurring twice starts at two positions. The suffixes beginning at those positions both start with it, so they share it as a prefix. The reverse holds too: anything two suffixes share as a prefix occurs at both their start positions, and so occurs twice.

Repeated substrings and shared suffix prefixes are therefore the same thing seen from two sides. That turns a search into a lookup.

Sort the suffixes. Any two that share a long prefix must now be neighbours, because everything ordered between them shares that prefix as well. So the longest shared prefix in the whole text is the longest shared prefix between some *adjacent* pair — there is no need to consider distant pairs at all. Build the LCP array, take its largest entry, and read the substring off the suffix it belongs to.

Two details are worth noticing. The occurrences may overlap: in "aaaa" the answer is "aaa", at positions 0 and 1. And the answer is not unique — several substrings can tie for longest, and which one comes back depends on the order the array is scanned.

## Pseudocode

```text
procedure LONGEST-REPEATED(s)
  sa ← suffix array of s
  lcp ← LCP array of s and sa      // overlap of each neighbouring pair
  best ← 0
  for r ← 0 to n − 2
    if lcp[r] > lcp[best] then best ← r
  return the first lcp[best] characters of the suffix at sa[best]
```

## Complexity

Dominated by building the suffix array: O(n log n), or O(n) with SA-IS. The LCP array is O(n) by Kasai and the scan is one pass. O(n) space.

## When to use

Plagiarism and duplicate detection, repeated blocks in a file for compression, repeated sequences in genomic data. The same shape answers more: the longest substring occurring at least k times is the largest minimum over any window of k − 1 consecutive LCP entries.

## Pitfalls

Requiring the occurrences to be disjoint is a genuinely different problem — the LCP answer allows them to overlap, and forcing them apart needs a binary search on the length. If the text is a concatenation of several documents, a separator that appears in none of them has to sit between them, or a "repeat" can straddle the join. And the answer being non-unique surprises people: an implementation that reports a different substring of the same length has not gone wrong.
