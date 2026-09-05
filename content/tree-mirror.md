# Mirror a tree

## Intuition

Mirroring a tree means holding it up to a looking-glass: what was on the left is now on the right, all the way down.

The whole algorithm is one observation. If you swap a node's two children, and then mirror each of those subtrees, the result is the mirror of the original — because a mirror image is exactly "swap here, and mirror everything below". There is no bookkeeping and no second pass.

The one place it goes wrong is the swap itself. Writing `n.left = n.right` and then reading `n.left` back to fill the right slot gives both sides the same subtree, and half the tree is gone. Hold the old left in a temporary first. The page draws both moves as one step for that reason.

A search tree makes the result easy to check. A binary search tree read left to right comes out in increasing order; its mirror comes out in decreasing order, because every "smaller goes left" has become "smaller goes right". The mirrored tree is still a valid tree — just not a search tree by the usual convention any more. That is worth noticing: mirroring destroys the very property that made the original useful for lookups.

Note that leaves cost nothing. Swapping two empty slots is a no-op, so the number of real swaps is the number of nodes with at least one child.

## Pseudocode

```text
function MIRROR(n)
  if n = null: return
  left ← n.left            // hold it before it is overwritten
  n.left  ← n.right
  n.right ← left
  MIRROR(n.left)
  MIRROR(n.right)
```

## Complexity

O(n) time, one visit per node. Space is O(h) for the recursion — O(log n) balanced, O(n) on a degenerate tree. No extra structure is built: the tree is turned round in place.

## When to use

Checking whether a tree is symmetric (mirror it and compare, or compare the two halves directly), rendering a tree right to left, and as the standard warm-up for tree recursion.

## Pitfalls

Overwriting the left child before saving it. Assuming the mirrored tree is still a search tree. And mirroring in place when the caller still needed the original — take a copy first if it does.
