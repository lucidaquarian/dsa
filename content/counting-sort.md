# Counting sort

## Intuition

Every comparison sort needs at least n log n comparisons — a proved lower bound, not a failure of imagination. Counting sort gets around it by never comparing anything.

If the values are whole numbers in a known range, each can be used as an address rather than something to compare. Tally how many of each there are, then turn the tallies into running totals, so each entry says how many values are at or below it — exactly the position the last of those values belongs in.

Walking the input backwards and placing each value at its running total puts everything home in one pass. The backwards direction is what makes it stable: the last equal value takes the last free slot, so equal values keep the order they arrived in. That matters when the numbers are keys attached to records.

The counting array is indexed from the smallest value, not zero, so negatives cost nothing extra and a narrow range far from the origin costs only its width.

The catch is that range. A dozen values spread across a million need a million counters: this is linear in n *and* k, and k can dwarf n without warning.

## Pseudocode

```text
procedure COUNTING-SORT(a)
  lo ← min(a); hi ← max(a)
  count ← array of (hi − lo + 1) zeros
  for each v in a
    count[v − lo] ← count[v − lo] + 1       // how many of each value
  for i ← 1 to length(count) − 1
    count[i] ← count[i] + count[i − 1]      // how many at or below each value
  out ← array of length(a)
  for i ← length(a) − 1 down to 0           // backwards, to stay stable
    count[a[i] − lo] ← count[a[i] − lo] − 1
    out[count[a[i] − lo]] ← a[i]            // the count is the position
  return out
```

## Complexity

O(n + k) time and space, where k is the width of the value range. No comparisons at all. Stable, provided the placement loop runs backwards.

## When to use

Small integer keys with a bounded range: ages, grades, byte values, histogram buckets. It is also the engine inside radix sort, which is what makes its per-digit passes linear.

## Pitfalls

Running the placement loop forwards destroys stability while still sorting correctly — a bug no correctness test catches. A range far wider than the input makes it slower than a comparison sort despite being "linear". And it only works on values that can index an array.
