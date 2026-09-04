# Interpolation search

## Intuition

Looking up *Zeta* in a dictionary, nobody opens the middle — you open near the back, because you know where Z lives. Binary search always opens the middle, ignoring what the values themselves tell you.

Interpolation search uses that information. Given a range running from a low value to a high value, and a target somewhere between them, assume the values rise evenly and work out where the target would land. If the range covers 1 to 100 across a hundred slots and the target is 90, look at slot 90 — not slot 50.

The formula draws a straight line between the two ends: how far along in value the target sits, applied to how far along in position that would be. When the assumption holds, the number of candidates roughly square-roots each probe, giving about log log n of them. For a million values that is four looks, against twenty for binary search.

When the assumption fails, so does the method. Values clustered at one end make every estimate land in the same place, and the search degrades to stepping through one at a time: O(n), worse than the binary search it was trying to beat. The guarantee is what you trade away.

## Pseudocode

```text
procedure INTERPOLATION-SEARCH(a, target)
  lo ← 0; hi ← length(a) − 1
  while lo ≤ hi and a[lo] ≤ target ≤ a[hi]
    if a[hi] = a[lo] then                   // the range has flattened
      return a[lo] = target ? lo : not found
    guess ← lo + ⌊(target − a[lo]) × (hi − lo) ÷ (a[hi] − a[lo])⌋
    if a[guess] = target then return guess
    if a[guess] < target then lo ← guess + 1
    else hi ← guess − 1
  return not found
```

## Complexity

About O(log log n) probes on uniformly distributed values, O(n) in the worst case when they are not. O(1) space. Binary search's O(log n) is a guarantee; this is a bet on the data.

## When to use

Large, evenly spread, sorted data: timestamps at a steady rate, sequential identifiers, sensor readings. Where the distribution is unknown or lumpy, prefer binary search, or interpolate for a few probes and fall back.

## Pitfalls

Equal values at both ends divide by zero, so that case needs handling. The bounds check `a[lo] ≤ target ≤ a[hi]` is not decoration — without it the estimate can point outside the array. And the multiplication overflows for large values before the division brings it back down.
