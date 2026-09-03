# Selection sort

## Intuition

Selection sort fills the array from the left by repeatedly finding the smallest remaining value and placing it at the front of the unsorted region. After `i` rounds the first `i` positions hold the `i` smallest values in order and are never touched again.

The idea is to separate scanning from moving: a full scan locates the minimum, then one swap puts it in place. That gives the fewest writes of any comparison sort, at most `n − 1` swaps, however scrambled the input.

On the canvas, watch the `min` marker hop along the unsorted region as smaller bars appear, then one swap lands the winner at the boundary. The scan shortens by one each round.

## Pseudocode

```text
procedure SELECTION-SORT(a)
  n ← length(a)
  for i from 0 to n − 2
    min ← i
    for j from i + 1 to n − 1
      if a[j] < a[min] then min ← j
    if min ≠ i then swap a[i], a[min]
  return a
```

## Complexity

Round `i` compares `n − i − 1` candidates, totalling `n(n − 1)/2` comparisons whatever the input. Best, average, and worst are therefore all O(n²): the scan cannot stop early because a smaller value might still be at the far end. Swaps are bounded by `n − 1`, cheap but not enough to change the bound. Space is O(1), holding only `i`, `j`, and `min`.

## When to use

- Small inputs where writes are expensive, such as flash memory, since each element moves at most once per round.
- Teaching the difference between comparisons and data movement.
- Prefer insertion sort for nearly sorted data; selection sort cannot exploit existing order.
- Beyond small arrays, use heap sort, the same idea with an O(log n) selection step.

## Pitfalls

- The swap can carry an element past equal values, so the sort is unstable.
- Using `<=` instead of `<` picks the last minimum and makes instability worse.
- Sorted input is not fast: the canvas shows the full scan every round even when nothing moves.
- Dropping the `min ≠ i` check performs a harmless but wasteful self-swap.
