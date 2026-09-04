# Tree diameter and centre

## Intuition

The diameter of a tree is the longest path in it. Trying every pair costs O(V²); two sweeps are enough, and the reason is worth a minute.

Start anywhere and walk out breadth-first. The node you finish furthest from the start is *always* one end of some longest path. Why: suppose it were not, and let the true longest path be `p`. The walk from the start reaches `p` somewhere; from that meeting point, the further of `p`'s two ends is at least as far as anything else, so the furthest node found is at least as far as that end — and swapping it in gives a path just as long. So it is an end of a longest path after all.

That gives one end for free. Sweep again from it, and the furthest node this time is the other end. The path between them is the diameter, and the node halfway along it is the tree's centre — the node whose furthest node is as close as possible. A tree has one centre, or two when the diameter has an odd number of edges.

On the canvas each node shows its distance from the current start, and the second sweep's numbers are the ones that count.

## Pseudocode

```text
procedure DIAMETER(tree)
  a ← the furthest node from any starting node    // breadth-first
  b, parent ← the furthest node from a, and how it was reached
  path ← follow parent back from b to a
  return path, and the node or two halfway along it
```

## Complexity

Two breadth-first searches, O(V) each on a tree, since a tree has V − 1 edges. Space is O(V) for the queue and the parent map.

## When to use

- Any "longest route" question on a network with no cycles: a road tree, a file hierarchy, a phylogeny.
- Finding the centre for a rooting that keeps depth small, before a divide-and-conquer over the tree.
- On a graph with cycles this argument collapses; the longest path there is NP-hard.

## Pitfalls

- The trick needs a *tree*. One extra edge, and the furthest node need not be an endpoint at all.
- With weighted edges use the largest total weight rather than the fewest hops; the two sweeps still work.
- The centre is not always the middle *node*: with an odd diameter the middle falls on an edge, and both its ends are centres.
