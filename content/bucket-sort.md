# Bucket sort

## Intuition

Counting sort needs a counter per value, which fails on wide ranges. Radix sort needs digits. Bucket sort takes a third route: divide the range into bands, drop each value into its band, sort the bands, read them out in order.

Nothing is compared to decide where a value goes — arithmetic on the value picks the band. Comparisons happen only *inside* a band, where there is little to compare, and the bands are already in order relative to each other. Concatenating them is the whole merge step.

Whether this is fast depends entirely on the data. If the values spread evenly across the bands, each band holds about n/k values, and sorting each with something quadratic costs about n²/k² per band, so k of them cost n²/k — linear when k grows with n. If the values all land in one band, you have paid for the distribution and then run the inner sort on everything: quadratic, and slower than just using the inner sort.

So this is a bet on the distribution, in the same way interpolation search is. It is the right bet when you know the data is roughly uniform, and a poor one otherwise.

## Pseudocode

```text
procedure BUCKET-SORT(a, k)
  lo ← min(a); hi ← max(a)
  buckets ← k empty lists
  for each v in a
    at ← ⌊(v − lo) ÷ (hi − lo + 1) × k⌋      // arithmetic, not comparison
    append v to buckets[at]
  for each b in buckets
    INSERTION-SORT(b)                        // each is small, so this is cheap
  return concatenation of buckets
```

## Complexity

O(n + k) at best, O(n²) at worst when everything lands in one bucket. The average is O(n + n²/k + k), which is linear when k is proportional to n and the values are uniform. Space is O(n + k). Stable if the inner sort is.

## When to use

Uniformly distributed data over a known range — sensor readings, random floats, evenly spread scores. It also suits data that arrives already grouped by key.

## Pitfalls

A skewed distribution destroys it, and no correctness test will notice. Choosing k too small leaves the inner sort doing all the work; too large wastes space on empty buckets. And the band arithmetic must clamp the largest value, which otherwise indexes one past the last bucket.
