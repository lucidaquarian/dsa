# d-ary heap

## Intuition

A binary heap is the case d = 2, and nothing about the idea changes when d grows. Node i keeps its children at fixed offsets — d·i + 1 to d·i + d — and its parent at (i − 1) ÷ d.

Two things change together, in opposite directions. The tree gets shallower — log_d n rather than log₂ n — so a sift-down walks fewer levels. But each level costs d comparisons rather than 2, since the smallest child must be found among more.

For sift-down those more than cancel — d·log_d n grows with d — so extraction gets dearer. Sift-up is different: rising compares against one parent per level whatever d is, so insertion and decrease-key get *cheaper* as d grows. A workload heavy in decrease-key and light in extraction therefore wants a larger d, which is why Dijkstra on a dense graph is usually run with d = 4.

There is a second reason, invisible in the operation counts. The d children are adjacent in the array, so a sift-down reads one contiguous run per level rather than jumping between distant halves. On real hardware that turns d scattered reads into roughly one cache line, and the gain often exceeds what comparison counts predict.

## Pseudocode

```text
parent(i) = ⌊(i − 1) / d⌋
children(i) = d·i + 1 … d·i + d       // adjacent in the array

procedure SIFT_DOWN(a, i, d)
  loop
    best ← i
    for c ← d·i + 1 to min(d·i + d, n − 1)
      if a[c] < a[best] then best ← c // d comparisons, not 2
    if best = i then return
    swap(a, i, best); i ← best        // but only log_d n levels
```

## Complexity

Insert and decrease-key are O(log_d n), improving as d grows; extract-min is O(d · log_d n), worsening. Build-heap is O(n) for every d. Space is O(n), the tree implicit in the indices.

## When to use

Dijkstra and Prim on graphs with many more edges than vertices, where decrease-key dominates; d = 4 is usual. Also where cache behaviour matters more than comparison counts.

## Pitfalls

The index arithmetic is easy to get subtly wrong: the parent is (i − 1) ÷ d, not i ÷ d, and children run to d·i + d inclusive. The last node with children is at (n − 2) ÷ d; starting the build elsewhere leaves part of the array unheaped. And d = 1 degenerates into a sorted list.
