# Linear search

## Intuition

Linear search answers "where is this value?" by examining every element from the front until a match appears. It assumes nothing about the order of the data, which is why it is the only option for an unsorted array.

The idea is exhaustive checking: each element is inspected once and the scan stops at the first match, so the returned index is always the leftmost occurrence. If the loop reaches the end, the function returns `−1`.

On the canvas, watch the cursor step from left to right, comparing each bar against the target. The search ends at the highlighted match or after every bar has been visited.

## Pseudocode

```text
procedure LINEAR-SEARCH(a, target)
  for i from 0 to length(a) − 1
    if a[i] = target then return i
  return −1
```

## Complexity

The work is one comparison per visited element. A target at index 0 costs one comparison: the O(1) best case. An absent target, or one at the last position, forces all `n` checks: O(n). A present target at a random position needs about `n/2` comparisons, still O(n). Space is O(1) because only the loop index is stored.

## When to use

- Unsorted data, or data too small for sorting or indexing to pay off.
- Linked lists and other structures without random access, where binary search cannot jump to the middle.
- One-off scans where the first match is wanted.
- Reach for binary search on sorted arrays, or a hash map for repeated lookups.

## Pitfalls

- Treating `−1` as a valid index; callers must check the sentinel.
- Loose equality on mixed types can match unintended values; the displayed code uses `===`.
- Expecting the average to beat the worst by much; with the target absent the full scan is unavoidable.
- Repeating linear search inside a loop turns O(n) into O(n²) overall.
