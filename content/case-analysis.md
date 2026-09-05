# Best, average and worst case

## Intuition

An algorithm does not have *a* running time. It has one per input, and the three cases ask three questions about that spread: the least it could do, the most, and what it typically does.

Insertion sort shows all three cleanly because the code never changes — only the arrangement it is handed.

**Sorted input is the best case.** Each value is compared with the neighbour immediately to its left, which is already smaller, and stops. That is one comparison per value: exactly *n* − 1, and no shifts at all. Insertion sort on sorted input is a linear algorithm.

**Reversed input is the worst case.** Every value is smaller than everything to its left, so each walks the whole prefix. The comparisons add up as 1 + 2 + … + (*n* − 1) = *n*(*n* − 1)/2, with a shift for every one.

**Random input is the average case,** and the important thing about it is where it lands. Each value walks about half its prefix, giving roughly *n*²/4 — half the worst case, which sounds encouraging until you notice that halving a quadratic leaves it quadratic. The average case shares the worst case's *order*; it does not sit between the two orders, only between the two counts.

That distinction is the point. "Best case O(n)" is true of insertion sort and almost never relevant: best cases are rare and you do not choose your input. Quote the worst case when you need a guarantee. The average needs a stated distribution to mean anything — average over *what*?

The counters below are the whole argument: same code, same values, three arrangements, and counts that differ by an order.

## Pseudocode

```text
for i ← 1 to n − 1
  v ← a[i]; j ← i − 1
  while j ≥ 0 and a[j] > v      // one comparison per turn
    a[j + 1] ← a[j]             // one shift
    j ← j − 1
  a[j + 1] ← v
```

## Complexity

O(n) best, O(n²) average and worst, O(1) extra space.

## When to use

Insertion sort itself is worth using on nearly-sorted or very small inputs, which is why Tim sort and intro sort both fall back to it.

## Pitfalls

Quoting a best case as if it were typical. Assuming the average case is a different order from the worst. And averaging without saying over which distribution.
