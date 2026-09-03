# Quick sort (Lomuto)

## Intuition

Quick sort picks a pivot, rearranges the range so smaller elements sit to its left and the rest to its right, then sorts the two sides independently. Once placed, the pivot never moves.

The Lomuto partition here takes the last element `a[hi]` as pivot and keeps one boundary `i`. As `j` scans left to right, any element smaller than the pivot is swapped to position `i` and the boundary advances. A final swap drops the pivot at `i`, between the two groups.

On the canvas, the pivot bar stays at the right edge while `j` sweeps and `i` marks the growing region of smaller values.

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

Partitioning a range of length `m` costs `m − 1` comparisons, so total time is the sum of range lengths over the recursion tree. A pivot near the middle gives O(log n) levels of O(n) work: O(n log n) best and average. An always-extreme pivot, as with sorted input, leaves one side empty and the tree degenerates to `n` levels: O(n²). Space is O(log n) for the recursion stack when partitions are balanced; partitioning is in place. In the degenerate O(n²) case the stack also grows to O(n), since the code recurses on the larger side without a depth guard.

## When to use

- General-purpose in-memory sorting.
- When merge sort's O(n) buffer is unwelcome.
- Reach for heap sort or merge sort when a guaranteed O(n log n) bound is required.

## Pitfalls

- Sorted input with a last-element pivot hits the O(n²) case.
- Many duplicates also degrade, since equal values all go to one side.
- Recursing on `i` rather than `i ± 1` can loop forever.
