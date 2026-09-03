# Insertion sort

## Intuition

Insertion sort builds a sorted prefix one element at a time, like arranging a hand of cards: take the next card, slide it left past every larger card, and drop it where it fits. Everything left of the current index is sorted; everything right of it is untouched.

The key idea is that inserting into sorted data only needs a backwards walk until a smaller or equal value appears. The displayed code uses adjacent swaps, so the new element travels left one slot per step.

On the canvas, follow the boundary between sorted prefix and unsorted remainder. Each outer iteration picks up the bar at the boundary and the inner loop drags it left until its neighbour is no longer larger.

## Pseudocode

```text
procedure INSERTION-SORT(a)
  for i from 1 to length(a) − 1
    j ← i
    while j > 0 and a[j − 1] > a[j]
      swap a[j − 1], a[j]
      j ← j − 1
  return a
```

## Complexity

The inner loop runs once per inversion involving element `i`, so total work is the number of inversions plus `n − 1` boundary checks. Sorted input has no inversions: O(n) best case. Reversed input has `n(n − 1)/2` inversions: O(n²) worst case, and random input averages half that, still O(n²). Space is O(1) because elements move by in-place swaps.

## When to use

- Small arrays, where its low constant factor beats divide-and-conquer sorts; library sorts often switch to it for short runs.
- Nearly sorted data, where few inversions remain.
- Online settings where values arrive one at a time.
- For large random inputs, reach for merge sort, quick sort, or heap sort.

## Pitfalls

- Using `>=` in the inner comparison swaps equal elements and loses stability.
- Omitting the `j > 0` guard reads `a[−1]` when the new element is the smallest so far.
- Swapping costs about three writes per step where shifting needs one; the canvas shows each element moving one slot at a time.
- One small value at the far end still forces a full-length walk.
