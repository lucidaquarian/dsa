# Tree diameter by DP

## Intuition

The diameter is the longest path in a tree. The famous trick finds it with two breadth-first sweeps: walk out from anywhere, then walk out from wherever you landed. This page does something different, and the difference matters.

Root the tree anywhere. Every path now has a single highest point — the node closest to the root that it passes through. A path either goes straight down from that node, or comes up one branch and back down another. So if each node knows how deep it reaches below itself, it can also price the longest path it tops: the two deepest branches below it, glued together.

Let down[*v*] be the longest path from *v* into its own subtree. For a leaf it is zero; otherwise it is one more than the deepest child's. The best two child branches sum to the longest path whose highest point is *v*, and the largest of those over all nodes is the diameter.

Only the deeper branch is passed up. The second is already spent — a path that comes up two branches into *v* cannot also continue above it.

The two-sweep trick is shorter, but it is a fact about the metric, not a recurrence: it hands back one path and nothing else. This version leaves a number at every node for the rest of the pass to use. Weights trouble neither — only the "+1" changes.

## Pseudocode

```text
best ← 0
for v in post-order(root)
  first ← second ← 0
  for c a child of v
    branch ← down[c] + 1
    if branch > first:   second ← first;  first ← branch
    else if branch > second:  second ← branch
  down[v] ← first
  best ← max(best, first + second)
```

## Complexity

O(*V*) time and O(*V*) space — one visit per node, and each node compares itself once against each child, which is one comparison per edge. Measuring the diameter by searching out from every node instead costs O(*V*²).

## When to use

When the path has to report more than its length, or when the diameter is one of several things the same pass computes. On a tree that only needs the number, two sweeps are simpler — weighted or not.

## Pitfalls

Passing first + second up instead of first. Starting second at −∞ rather than 0, which breaks nodes with one child. And assuming the answer is at the root: the summit can be any node.
