# Binary search

## Intuition

Binary search finds a target in a sorted array by repeatedly halving the range that could still contain it. Comparing the middle element with the target reveals which half is impossible, and that half is discarded unseen.

The idea is that sorted order turns one comparison into information about many elements. Bounds `lo` and `hi` bracket the live range; after each probe one of them moves past `mid`, so the range at least halves. The loop ends when the bounds cross, meaning no candidates remain.

On the canvas, watch the live range collapse. The `mid` marker probes its centre, then the left or right portion is greyed out. A match highlights the bar and stops; an empty range returns `−1`.

## Pseudocode

```text
procedure BINARY-SEARCH(a, target)
  lo ← 0, hi ← length(a) − 1
  while lo ≤ hi
    mid ← ⌊(lo + hi) / 2⌋
    if a[mid] = target then return mid
    if a[mid] < target then lo ← mid + 1
    else hi ← mid − 1
  return −1
```

## Complexity

Each iteration does constant work and at least halves the range, so after `k` iterations at most `n / 2^k` elements remain. The range empties after about `log₂ n` iterations, giving O(log n) for the worst case (target absent or found last) and the average case. The best case is O(1): the first probe lands on the target. Space is O(1) because only three indices are kept and nothing recurses.

## When to use

- Sorted arrays, or any random-access sequence with a monotone predicate, such as "the first `x` where `f(x)` holds".
- Repeated lookups where sorting once beats scanning each time.
- Numeric answers found by bisection, such as the largest feasible capacity.
- Reach for linear search on unsorted or tiny data, and a hash map for equality-only lookups.

## Pitfalls

- Unsorted input returns arbitrary results with no error; the canvas shows a half being discarded that actually holds the target.
- Writing `while lo < hi` misses a range of one element.
- Setting `lo ← mid` or `hi ← mid` instead of `mid ± 1` can loop forever.
- With duplicates the returned index is any match, not necessarily the first.
