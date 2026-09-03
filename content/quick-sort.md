# Quick sort (Lomuto)

## Intuition

Quick sort picks a pivot, rearranges the range so smaller elements sit to its left and the rest to its right, then sorts the two sides independently. Once placed, the pivot never moves again.

The Lomuto partition here takes the last element `a[hi]` as pivot and keeps one boundary `i`. As `j` scans left to right, any element smaller than the pivot is swapped to position `i` and the boundary advances. A final swap drops the pivot at `i`, exactly between the two groups.

On the canvas, the pivot bar stays at the right edge while `j` sweeps and `i` marks the growing region of smaller values. After the last swap the pivot lands in its sorted slot and each side is partitioned in turn.

## Pseudocode

```text
procedure QUICK-SORT(a, lo, hi)
  if lo ≥ hi then return
  pivot ← a[hi]
  i ← lo
  for j from lo to hi − 1
    if a[j] < pivot
      swap a[i], a[j]
      i ← i + 1
  swap a[i], a[hi]
  QUICK-SORT(a, lo, i − 1)
  QUICK-SORT(a, i + 1, hi)
```

## Complexity

Partitioning a range of length `m` costs `m − 1` comparisons, so total time is the sum of range lengths across the recursion tree. A pivot near the middle gives O(log n) levels of O(n) work: O(n log n) best and average. A pivot that is always extreme, as with sorted input under Lomuto, leaves one side empty and the tree degenerates to `n` levels: O(n²). Space is O(log n) for the recursion stack when balanced, since partitioning is in place.

## When to use

- General-purpose in-memory sorting where average speed and cache behaviour matter most.
- When memory is tight and merge sort's O(n) buffer is unwelcome.
- Reach for heap sort or merge sort when a guaranteed O(n log n) bound is required.
- Reach for a stable sort when equal keys must keep their order.

## Pitfalls

- Sorted or reversed input with a last-element pivot hits the O(n²) case; the canvas shows one side of each partition staying empty.
- Many duplicates also degrade, because `a[j] < pivot` sends all equal values to one side.
- Skipping the final `swap a[i], a[hi]` leaves the pivot at the end.
- Recursing on `i` instead of `i − 1` and `i + 1` re-sorts the pivot and can loop forever.
