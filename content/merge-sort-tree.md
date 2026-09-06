# Merge sort tree (range rank query)

## Intuition

How many values in positions l…r are above x? Scanning the range answers it in O(r − l): fine once, hopeless for thousands of queries.

A segment tree stores one number per node — a sum, a minimum — because that is all its question needs. This one is different: whether a value is above x cannot be read off a sum, and x changes every query. So store more. Give each node the whole segment beneath it, sorted — merge sort already produces exactly that on the way back up, and a merge sort tree is one that keeps every intermediate array.

A range then breaks into O(log n) whole nodes, as in any segment tree, each holding its segment sorted. The values above x in a sorted block are a suffix of it, so one binary search per block finds where that suffix starts and its length is the count. A block twice as long costs one extra probe.

## Pseudocode

```text
BUILD(node, lo, hi)
  if lo = hi then sorted[node] ← [a[lo]]
  else sorted[node] ← merge(BUILD(left half), BUILD(right half))

ABOVE(node, lo, hi, l, r, x)
  if r < lo or hi < l then return 0             // disjoint
  if l ≤ lo and hi ≤ r then                     // covered whole
    return length(sorted[node]) − UPPER_BOUND(sorted[node], x)
  return ABOVE(left half) + ABOVE(right half)

UPPER_BOUND(s, x)
  binary search for the first index of s holding more than x
```

## Complexity

The tree has log n levels, each storing every value once, so building it is one merge sort: O(n log n) time and O(n log n) space — the price of keeping every merge. A query splits into at most 2·log n blocks and pays O(log n) inside each, so O(log² n) however wide the range.

## When to use

- Many range questions of the form "how many are above or below", on a fixed array.
- As the counting layer in offline problems: inversions inside a range, or a k-th smallest found by binary searching on the answer.
- With updates, a wavelet tree fits better; rebuilding this one does not.

## Pitfalls

- The bound must match the comparison: strictly above x needs the upper bound, and the lower bound differs whenever x is itself in the block.
- Positions inside a node index a sorted copy, not the array.
- Merging the children rather than re-sorting each node keeps the build at n log n.
