# Merge sort

## Intuition

Merge sort splits the problem in half. A single element is already sorted; two sorted halves combine into one run by repeatedly taking the smaller front element from either side.

The idea that makes it work is that merging is linear: one pass with two cursors produces the combined run. Because the split divides evenly at `mid`, the recursion has about `log₂ n` levels, each doing `n` work in total.

On the canvas, watch the range collapse to single elements, then pairs, quartets, and longer runs merge back as cursors `i` and `j` advance.

## Pseudocode

```text
procedure MERGE-SORT(a, lo, hi)
  if lo ≥ hi then return
  mid ← ⌊(lo + hi) / 2⌋
  MERGE-SORT(a, lo, mid)
  MERGE-SORT(a, mid + 1, hi)
  merged ← empty, i ← lo, j ← mid + 1
  while i ≤ mid and j ≤ hi
    append the smaller of a[i], a[j] (a[i] on ties), advancing it
  append remaining a[i..mid], then a[j..hi]
  copy merged into a[lo..hi]
```

## Complexity

Each recursion level merges every element once, O(n) per level, over O(log n) levels: O(n log n). The split never depends on the data, so best, average, and worst are all O(n log n). Space is O(n) for the `merged` buffer at the top level, which dominates the O(log n) recursion depth.

## When to use

- When a stable sort is required, such as ordering records by a secondary key.
- When a guaranteed O(n log n) bound matters most.
- Linked lists and external sorting.
- Reach for quick sort or heap sort when the O(n) buffer is unaffordable.

## Pitfalls

- Using `<` instead of `≤` in the merge breaks stability.
- Recursing on `mid` rather than `mid + 1` for the right half loops forever.
- Dropping the tail loops loses the leftover run.
