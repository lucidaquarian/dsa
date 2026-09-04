# Two pointers: pair sum

## Intuition

Given a sorted list, find two values adding to a target. Checking every pair costs O(n²), and sorting has already given us something better to work with.

Put one finger at each end. Their sum is either right, too small, or too big — and in the last two cases one of the two values can be discarded outright. If the sum is too small, then the low value paired with anything at or below the high finger is smaller still, so no pair involving that low value can ever reach the target: move the low finger up. If the sum is too big, the high value overshoots against everything from the low finger upwards, so move the high finger down.

Each step throws away a whole row or column of the pairs you would otherwise have checked. The fingers only ever move towards each other, so the whole search takes one pass, and when they meet every pair has been ruled out.

On the canvas the two fingers close in, and the value being discarded dims as it goes.

## Pseudocode

```text
procedure PAIR-SUM(a, target)          // a is sorted
  lo ← 0; hi ← length(a) − 1
  while lo < hi
    sum ← a[lo] + a[hi]
    if sum = target then return (lo, hi)
    if sum < target then lo ← lo + 1   // that low value can never reach it
    else hi ← hi − 1                   // that high value always overshoots
  return none
```

## Complexity

One pass: the two fingers move n steps between them, so O(n) time and O(1) space. Sorting first, if the input is not already sorted, costs O(n log n) and dominates.

## When to use

- Any question about pairs in sorted data: closest pair to a target, counting pairs under a limit, three-sum with an outer loop.
- Merging two sorted lists, or partitioning in place, which use the same idea with the fingers moving the same way.
- If the data is unsorted and you only need existence, a hash set answers in one pass without sorting.

## Pitfalls

- The array must be sorted. On unsorted input the discard argument is simply false.
- Use `lo < hi`, not `lo <= hi`, unless a value is allowed to pair with itself.
- Duplicate values need care when counting pairs rather than finding one: advance past the whole run.
