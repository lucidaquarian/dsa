# Search a rotated sorted array

## Intuition

Rotate a sorted array: `[10, 20, 30, 40, 50]` becomes `[30, 40, 50, 10, 20]`. It rises, drops exactly once, and rises again. Binary search assumes order throughout; this has order almost everywhere, which turns out to be enough.

Cut it anywhere. There is only one drop, so it cannot be in both halves: **at least one half is entirely in order**. Compare the first element of the range with the middle one. If the first is smaller, the left half has no drop and is sorted; otherwise the drop is there, so the right half is the sorted one.

That gives a half you can reason about. Ask whether the target lies within its range of values. If it does, it is in that half or nowhere, so discard the other. If it does not, it cannot be in the sorted half, so discard *that* one. Either way half goes, at the cost of one extra comparison per step.

Finding the pivot first is unnecessary — a common approach, but two searches where one will do.

Duplicates break it. In `[2, 2, 2, 1, 2]` the first and middle elements are equal, which says nothing about where the drop is, and the worst case degrades to looking at everything.

## Pseudocode

```text
procedure SEARCH-ROTATED(a, target)
  lo ← 0; hi ← length(a) − 1
  while lo ≤ hi
    mid ← ⌊(lo + hi) ÷ 2⌋
    if a[mid] = target then return mid
    if a[lo] ≤ a[mid] then                  // the left half is the sorted one
      if a[lo] ≤ target < a[mid] then hi ← mid − 1
      else lo ← mid + 1
    else                                    // otherwise the right half is
      if a[mid] < target ≤ a[hi] then lo ← mid + 1
      else hi ← mid − 1
  return not found
```

## Complexity

O(log n) time and O(1) space, as for binary search — the rotation costs one comparison per step, not a factor. With duplicates the worst case becomes O(n).

## When to use

Circular buffers, wrapped logs, any sorted sequence whose start moved. The same "which half is sorted" test also finds the rotation point and the minimum.

## Pitfalls

The comparison must be `a[lo] ≤ a[mid]`, not `<` — with two elements left they can be the same one, and a strict test takes the wrong branch. The range checks need the right open and closed ends, since `a[mid]` is already ruled out. And duplicates need another approach.
