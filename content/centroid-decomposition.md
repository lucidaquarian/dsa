# Centroid decomposition

## Intuition

Divide and conquer wants to halve the problem. On an array that is easy; on a tree it is not, because cutting an edge can leave almost everything on one side.

Cutting at a *node* can always balance it. Every tree has a centroid: a node whose removal leaves no piece holding more than half the nodes. Start anywhere and look at the pieces around you. If one of them holds more than half, the centroid must lie inside it, so step that way; the piece you just came from can never grow past half again. When no neighbouring piece is over half, you are standing on the centroid.

Remove it, and recurse on each piece. The result is a second tree — the decomposition tree — whose root is the first centroid and whose children are the centroids of the pieces. Because every piece is at most half of what it came from, that tree is shallow no matter how stringy the original is: a path of a thousand nodes still decomposes in ten levels.

That depth is the point: any path passes through the centroid of the smallest piece holding both its ends, so there are only log n pieces to check.

## Pseudocode

```text
procedure DECOMPOSE(piece, level)
  v ← any node of piece
  while some component below v holds more than |piece| / 2
    v ← the root of that component        // step towards the weight
  record v at this level, then remove it
  for each component left behind          // each at most |piece| / 2
    DECOMPOSE(component, level + 1)
```

## Complexity

Finding a centroid costs one walk over the piece, O(k) for a piece of k nodes. Every level partitions the original tree, so a whole level costs O(n), and halving caps the number of levels at ⌊log₂ n⌋ + 1. Total O(n log n) time, O(n) space.

## When to use

- Path queries over a whole tree: counting pairs at a given distance, or nearest marked node.
- Building a structure where each node need only store one entry per ancestor centroid — log n of them.

## Pitfalls

- Sizes must be recomputed within the current piece. Reusing the sizes from the original rooting picks the wrong node and loses the bound.
- The bound is on the pieces, not on the recursion count: a decomposition that terminates is not necessarily logarithmic.
