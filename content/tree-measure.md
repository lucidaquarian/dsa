# Tree height and size

## Intuition

Two questions about a tree — how many nodes are in it, and how far down does it go — turn out to be the same walk asked twice.

Neither can be answered where you are standing. A node knows nothing about its own subtree until both children have reported back, so the work happens on the way *up*, not on the way down. Descend to the bottom, and let each node combine what its two children returned.

The combination is the only part that differs. Size is one plus both children's sizes: the node itself, plus everything under it. Height is one plus the **taller** of the two, because the longest way down through this node goes through whichever child is deeper, and the other one is irrelevant.

The base case is what makes the numbers line up. An empty slot has size 0 and height −1. Minus one looks odd until you count what height means: edges below the node, not nodes on the path. A single leaf is then 1 + (−1) = 0, which is right — there is nothing below it.

Because each empty slot returns as well as each node, a tree of *n* nodes produces exactly 2n + 1 returns whatever shape it is. That count is the honest cost of the walk, and the panel shows it climbing.

## Pseudocode

```text
function MEASURE(n)
  if n = null: return (height: −1, size: 0)
  left  ← MEASURE(n.left)
  right ← MEASURE(n.right)
  return (height: 1 + max(left.height, right.height),
          size:   1 + left.size + right.size)
```

## Complexity

O(n) time — every node and every empty slot is reached once. Space is O(h) for the call stack: O(log n) on a balanced tree, O(n) on a spine.

## When to use

Any question whose answer at a node is built from its children's answers: counting leaves, checking balance, summing values. This shape — recurse, combine, return — is the whole of tree recursion.

## Pitfalls

Measuring height in nodes rather than edges is a common off-by-one, and both conventions appear in textbooks; pick one and say which. Using `+` where `max` belongs turns height into size. And a deep tree can overflow the call stack long before it runs out of memory.
