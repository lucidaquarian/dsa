# Median of a stream (two heaps)

## Intuition

The median of everything seen so far, updated as each value arrives. A sorted list gives the answer instantly but costs O(n) per insertion to maintain; re-sorting each time is worse.

The median only needs the middle. The ordering of the rest is never asked for, so it need not be maintained. Split the values in half and keep each in a heap facing the middle: the lower a max-heap, its root the largest small value; the upper a min-heap, its root the smallest large one. Those two roots straddle the median, both one lookup away.

A new value joins whichever half it belongs in: no larger than the lower root means the lower half. That may leave the halves uneven, so one root moves across. Only roots ever move between the heaps, which is why a rebalance is one operation, not a re-sort.

Keeping the lower half equal in size or exactly one larger makes the answer a lookup: odd count, the lower root; even count, the average of the two. The convention is arbitrary but must be consistent, or the two cases disagree about which root to read.

The values inside each heap stay almost entirely unordered, which is the point: only the boundary between the halves is maintained, and only it is asked about.

## Pseudocode

```text
procedure MEDIAN_OF_STREAM(values)
  low ← max-heap; high ← min-heap        // smaller half, larger half
  for v in values
    if low empty or v ≤ low.peek() then low.push(v) else high.push(v)
    if low.size > high.size + 1 then high.push(low.pop())
    else if high.size > low.size then low.push(high.pop())
    emit low.size = high.size ? (low.peek()+high.peek())/2 : low.peek()
```

## Complexity

O(log n) per value — one push and at most one move — and O(n) space, since every value is kept. A sorted list is O(n) per insertion; a balanced search tree with subtree sizes is also O(log n) and answers any rank, not just the middle.

## When to use

Running statistics where the median is wanted rather than the mean — latency percentiles, sensor readings robust to outliers, any figure that should not be dragged by one extreme value.

## Pitfalls

The comparison decides the half and the rebalance the sizes; doing them in the wrong order puts a value in the wrong half. And the rebalance conditions are not symmetric: with the lower half allowed to be one larger, the two tests must differ by exactly that one.
