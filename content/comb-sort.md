# Comb sort

## Intuition

Bubble sort's weakness is turtles: small values near the end that move one place per pass, forcing a pass per element. Cocktail shaker fixes one turtle by sweeping backwards. Comb sort fixes them all at once, while still only sweeping forward.

The change is to compare values that are far apart rather than adjacent. Start with a gap of about the array's length and compare every pair that distance apart, swapping when they are out of order. A turtle at the far end is now swapped a long way in a single move. Then shrink the gap and sweep again, and keep shrinking until the gap reaches 1 — at which point this is ordinary bubble sort, but on an array where nothing is far from home any more.

The shrink factor matters more than it looks. Dividing by 1.3 works best empirically; shrinking too slowly wastes passes, too quickly leaves turtles alive. It has no elegant justification — it was arrived at by measurement, which is unusual enough to notice.

One detail is essential: shrinking the gap proves nothing on its own. The loop must continue until a pass at gap 1 completes with no swaps at all. That final clean pass is what makes this a sort rather than a heuristic.

## Pseudocode

```text
procedure COMB-SORT(a)
  gap ← length(a); swapped ← true
  while gap > 1 or swapped
    gap ← max(1, ⌊gap ÷ 1.3⌋)               // the shrink factor found by experiment
    swapped ← false
    for i ← 0 to length(a) − gap − 1
      if a[i] > a[i + gap] then
        swap a[i], a[i + gap]; swapped ← true
```

## Complexity

O(n log n) at best, O(n²) at worst, averaging near O(n²/2^p) for p gap reductions — in practice well better than bubble sort and well worse than merge or quick sort. O(1) space. Not stable: a wide-gap swap can move equal values past one another.

## When to use

When you want something noticeably better than bubble sort and much simpler to write than merge sort. It is a good demonstration of how much a single structural change can buy inside a quadratic algorithm.

## Pitfalls

Ending the loop when the gap reaches 1, rather than when a gap-1 pass is clean, leaves arrays unsorted. Forgetting `max(1, …)` produces a gap of 0 and an infinite loop. And it is not stable, so it is the wrong choice for records carrying payloads.
