# Point in polygon

## Intuition

Stand at the query point and fire a ray in any direction — to the right is convenient. Every time the ray crosses the boundary it passes from inside to outside or back again. It certainly ends outside, since it runs off to infinity, so the answer is decided by parity alone: an odd number of crossings means the point started inside, an even number means it started outside.

This works for any simple polygon, convex or not, with no preprocessing. Walk the edges, count the ones that cross the ray to the right of the point, and read the last bit of the count.

The whole difficulty is a corner sitting exactly on the ray. Counting both of its edges, or neither, can be right or wrong depending on whether the boundary passes through the ray there or merely touches it. The fix is to make the height test lopsided: an edge spans the ray when exactly one endpoint is *strictly above* it. A corner on the ray then belongs to the edge below it and not to the edge above, so a genuine crossing counts once, and a peak or a trough that merely grazes the ray counts zero times or twice — either way, evenly.

## Pseudocode

```text
crossings ← 0
for each edge (a, b) of the polygon
  if (a.y > q.y) ≠ (b.y > q.y)
    x ← a.x + (q.y − a.y)/(b.y − a.y) · (b.x − a.x)
    if x > q.x
      crossings ← crossings + 1
return crossings is odd
```

## Complexity

One pass over the *n* edges, a constant amount of arithmetic each: O(*n*) time and O(1) space, with no preprocessing. For many queries against one fixed polygon it is worth building a structure instead — a trapezoidal decomposition answers in O(log *n*) after O(*n* log *n*) work.

## When to use

For a handful of queries, or for a polygon that changes between them. It is short, needs no convexity, and handles holes if you feed it every boundary ring.

## Pitfalls

Getting the lopsided comparison wrong, so that a corner on the ray is counted twice. Points exactly on the boundary, for which "inside" is undefined and this test's answer is arbitrary — test for that separately if it matters. And the division: it needs the guard above it to have run first.
