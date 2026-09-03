# Bubble sort

## Intuition

Bubble sort orders an array by comparing neighbouring elements and swapping any pair that is out of order. Each pass carries the largest remaining value to the right end, where it settles for good, so the unsorted region shrinks by one per pass.

The idea that makes it work is locality: a swap moves a value one place, so only the two elements under comparison matter at any moment. The `swapped` flag adds an early exit, since a pass with no swaps proves the array is sorted.

On the canvas, watch the tallest bar bubble rightwards during each pass and the sorted tail grow while the inner loop range shortens.

## Pseudocode

```text
procedure BUBBLE-SORT(a)
  n ← length(a)
  for i from 0 to n − 2
    swapped ← false
    for j from 0 to n − i − 2
      if a[j] > a[j + 1]
        swap a[j], a[j + 1]
        swapped ← true
    if not swapped then stop
  return a
```

## Complexity

Pass `i` makes `n − i − 1` comparisons, so a full run costs about `n²/2` comparisons and, for reversed input, a similar number of swaps: O(n²) worst and average. The best case is O(n) because sorted input causes no swaps on the first pass and the flag ends the outer loop. Space is O(1): swaps are in place and only counters and a flag are stored.

## When to use

- Teaching comparison sorting, where every step is visible.
- Tiny, nearly sorted arrays, where the early exit finishes in linear time.
- Prefer insertion sort for small inputs in practice; it does fewer swaps.
- For anything larger, use merge sort, heap sort, or quick sort.

## Pitfalls

- Dropping the `swapped` flag makes the best case O(n²); the canvas shows wasted passes.
- Running the inner loop to `n − 1` re-examines the sorted tail every pass.
- Comparing with `>=` swaps equal values and breaks stability.
- A small value at the far right still needs `n − 1` passes to reach the front.
