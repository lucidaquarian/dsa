# Dutch national flag (3-way partition)

## Intuition

Sort an array holding only three distinct values — lows, middles and highs. A comparison sort would manage it in O(n log n), but three values is so little information that one pass is enough.

Keep three boundaries. Everything below `lo` is settled low, everything above `hi` is settled high, and `mid` is the value being looked at. The stretch from `mid` to `hi` has not been seen yet, and it shrinks by one on every step.

The three cases are short. A low belongs at the bottom, so swap it down and advance both `lo` and `mid`; the value that came back is one the low boundary had already cleared, so it is safe to step over. A middle is already where it belongs, so just advance `mid`. A high goes to the top — and here `mid` must *not* advance, because whatever came back from the high end has never been examined.

That asymmetry is the whole trick, and it is where the bug usually lives. When the array is finished the three bands read as red, white and blue, which is where the name comes from.

## Pseudocode

```text
procedure THREE-WAY-PARTITION(a)
  lo ← 0; mid ← 0; hi ← length(a) − 1
  while mid ≤ hi
    if a[mid] = LOW then
      swap a[lo], a[mid]; lo ← lo + 1; mid ← mid + 1
    else if a[mid] = HIGH then
      swap a[mid], a[hi]; hi ← hi − 1      // mid stays put
    else
      mid ← mid + 1
  return a
```

## Complexity

One pass, so O(n) time. The boundaries only move towards each other, and each step settles one value. No extra array, so O(1) space. At most n swaps.

## When to use

Whenever the values come from a tiny fixed set: sorting flags or grades, grouping by sign, or bucketing by a coarse key. It is also the partition step inside three-way quicksort, which is what makes that variant fast on arrays full of duplicates.

## Pitfalls

Advancing `mid` after a swap with the high end skips an unexamined value. Using `mid < hi` instead of `mid ≤ hi` drops the last value. The partition is not stable: equal values do not keep their original order, so it is the wrong tool if they carry payloads you care about.
