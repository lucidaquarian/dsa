# Cocktail shaker sort

## Intuition

Bubble sort has an asymmetry that costs it dearly. Each pass sweeps left to right, so a large value near the front is carried all the way to its place in a single pass — it keeps getting swapped forward. A small value near the back moves the other way, and swaps only move it one place per pass. Those stragglers are called turtles, and one of them alone forces bubble sort to run a pass per element.

Cocktail shaker sort fixes the asymmetry by sweeping both ways. Go up carrying the largest value to the end, then come back down carrying the smallest to the front. Each round settles a value at both ends, so the unsorted middle shrinks from two sides rather than one.

That is the entire change, and it is worth being clear about what it does and does not buy. A single turtle now gets home in one round instead of *n*. But on a randomly jumbled array the work is much the same — still O(n²), still one comparison per adjacent pair per pass. It removes a specific pathology, not the quadratic behaviour.

Like bubble sort, it stops early: if a whole round passes without a swap, the array is in order.

## Pseudocode

```text
procedure COCKTAIL-SORT(a)
  lo ← 0; hi ← length(a) − 1; swapped ← true
  while swapped and lo < hi
    swapped ← false
    for i ← lo to hi − 1                    // forwards: carry the largest up
      if a[i] > a[i + 1] then swap; swapped ← true
    hi ← hi − 1
    for i ← hi down to lo + 1               // backwards: carry the smallest down
      if a[i − 1] > a[i] then swap; swapped ← true
    lo ← lo + 1
```

## Complexity

O(n²) average and worst case, O(n) on already sorted input. O(1) space, and stable — equal values never swap past one another. Roughly twice as fast as bubble sort on nearly sorted data, and no better asymptotically.

## When to use

Rarely, in production. It earns its place as a teaching step: it isolates one specific weakness of bubble sort and shows what removing it does, which makes the limits of the quadratic family concrete.

## Pitfalls

Forgetting to narrow *both* bounds re-scans settled values every round. The backward loop's bounds are easy to get wrong by one, and a wrong bound here still sorts — it just does more work, which no correctness test will notice.
