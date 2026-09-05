# Suffix array (prefix doubling)

## Intuition

A suffix array is a text's suffixes, sorted, kept as their start positions. Questions about repeated structure become easy once you have one: two occurrences of a substring are two suffixes sharing a prefix, and sorting puts them side by side.

Sorting them directly is the obvious approach and the expensive one: two suffixes can agree for a long way before they differ, so one comparison can read most of the text.

Prefix doubling removes the reading. Rank every suffix by its first character — one pass, after which no character is looked at again. Suffixes starting with the same letter tie, and breaking those ties is the rest of the work.

To sort by the first two characters, notice that the first two at i are the first character of i followed by the first of i + 1, and both are already ranked. So the key for suffix i is the pair (rank of i, rank of i + 1): comparing two suffixes means comparing two pairs of small integers.

Sort by that and you have ranks by two characters; repeat with (rank of i, rank of i + 2) for four. Each round doubles the prefix covered, so log n rounds cover the text.

## Pseudocode

```text
procedure SUFFIX-ARRAY(s)
  rank ← each suffix ranked by its first character
  sa ← 0, 1, ..., n − 1
  for k ← 1, 2, 4, 8, ... while k < n
    key(i) ← (rank[i], rank[i + k] or −1 past the end)  // two ranked halves
    sort sa by key                                      // numbers, not strings
    rank ← positions in the new order, ties kept tied
  return sa
```

## Complexity

O(n log² n) with an ordinary comparison sort: log n rounds, each O(n log n). A radix sort on the pairs gives O(n log n); linear-time constructions (DC3, SA-IS) are what a library uses. O(n) space.

## When to use

Full-text indexes, longest repeated and common substrings, and pattern matching by binary search. With an LCP array it does most of what a suffix tree does, in far less memory.

## Pitfalls

The suffix that runs out first must sort before the one that continues — that is what the −1 is for, and getting it wrong reverses whole blocks. Ranks must stay tied when keys are equal, or later rounds break ties that do not exist. And on short texts the naive sort is faster: the doubling wins on length and repetition.
