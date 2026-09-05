# Count inversions

## Intuition

An inversion is a pair out of order: a larger value sitting to the left of a smaller one. The count measures how far a list is from sorted: zero when sorted, n(n−1)/2 when reversed, and always the number of swaps bubble sort would make.

Checking every pair costs n(n−1)/2 comparisons; merge sort already does a walk that finds them for nothing.

Split the list in half. Every inversion is inside the left half, inside the right half, or crosses between them. The recursive calls take care of the first two, and the merge sees exactly the third.

The trick is in the merge. Both halves are sorted by the time it runs. When the next value comes from the left, nothing is out of order. When the next value comes from the right, that value has jumped over every left-hand value still waiting — and because the left half is sorted, every one of those is greater than it. So one step settles a whole block of pairs at once, and adding the size of that block is what turns O(n²) counting into O(n log n).

## Pseudocode

```text
procedure COUNT(a, lo, hi)
  if lo ≥ hi then return 0
  mid ← ⌊(lo + hi) / 2⌋
  total ← COUNT(a, lo, mid) + COUNT(a, mid + 1, hi)
  i ← lo ;  j ← mid + 1 ;  merged ← empty
  while i ≤ mid and j ≤ hi
    if a[i] ≤ a[j] then append a[i] ; i ← i + 1
    else
      total ← total + (mid − i + 1)      // a[j] jumps every left value still waiting
      append a[j] ; j ← j + 1
  append what is left of both halves, copy merged back
  return total
```

## Complexity

The same recursion as merge sort, with a constant added to each merge step: T(n) = 2T(n/2) + Θ(n), which is Θ(n log n). Against Θ(n²) for the double loop, the saving comes from never naming most pairs — one addition stands for a whole block. Space is Θ(n) for the merge buffer.

## When to use

Measuring disorder: rank correlation, comparing two orderings, scoring how nearly sorted a stream is. A Fenwick tree over compressed values does the same job in one pass.

## Pitfalls

Adding one instead of the block size still sorts, and still gives the right answer whenever every block happens to be a single value, so the bug survives casual testing.
