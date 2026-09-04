# Intro sort

## Intuition

Quick sort is the fastest comparison sort in practice and quadratic at worst. Heap sort is never worse than n log n and reliably slower. Merge sort is n log n but needs a second array. Each is the wrong answer alone.

Intro sort — introspective sort — takes quick sort and watches how it is doing, counting how deep the recursion has gone. Past twice log₂ n, the pivots must be going badly: good pivots halve the range, and log₂ n levels would have finished. Rather than risk quadratic time, it hands that stretch to heap sort and takes the guarantee.

There is a third component. Below a small threshold, partitioning costs more than it saves, so short stretches are finished with insertion sort instead.

What makes this worth studying is that the fallback almost never fires. On ordinary data quick sort finishes well inside the limit, so intro sort *is* quick sort, at its speed. The limit is insurance: free when unneeded, and it converts the worst case from O(n²) to O(n log n) when it is not. Hence C++'s `std::sort`.

The classic input that triggers it is one already in order, if the pivot is the last element — every partition then peels off one value and the recursion goes n deep.

## Pseudocode

```text
procedure INTRO-SORT(a, lo, hi, depth)
  if hi − lo + 1 ≤ SMALL then
    INSERTION-SORT(a, lo, hi); return       // too small to partition
  if depth = 0 then
    HEAP-SORT(a, lo, hi); return            // quick sort is going badly: bail out
  p ← PARTITION(a, lo, hi)
  INTRO-SORT(a, lo, p − 1, depth − 1)
  INTRO-SORT(a, p + 1, hi, depth − 1)

procedure SORT(a)
  INTRO-SORT(a, 0, length(a) − 1, 2⌊log₂ length(a)⌋)
```

## Complexity

O(n log n) in every case — average, best and worst — with O(log n) stack space. Not stable, because quick sort's partition is not. In practice it runs at quick sort's speed, since the fallback rarely fires.

## When to use

Whenever you want quick sort's speed without its worst case, and do not need stability. It is the standard library sort in C++ and the model for several others.

## Pitfalls

The depth limit must be a real bound, not a guess: too generous and the quadratic case still happens. Falling back to a sort that is itself quadratic defeats the point. And it is unstable, so it is the wrong choice for records with payloads.
