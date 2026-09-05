# Andrew's monotone chain

## Intuition

Graham's scan needs a pivot, an angular order and a tie-breaking rule. Andrew's monotone chain replaces all three with the cheapest ordering there is: sort by *x*, breaking ties by *y*.

Once the points are in that order, build the hull in two halves. Sweeping left to right and keeping only left turns traces the underside of the set; the same sweep run right to left traces the top. Each half is a chain that is monotone in *x* — it never doubles back — which is what makes one pass enough.

The inner loop is exactly Graham's: push the next point, and while the top two and the newcomer do not make a left turn, pop the middle one. The difference is what the order means. Angle around a pivot places every point on one closed tour; *x* order places them on two open ones, so nothing needs to know where the hull begins.

Join the halves by dropping the last point of each — the leftmost and rightmost points appear in both — and the ring is complete, written anticlockwise from the leftmost point.

## Pseudocode

```text
sort points by x, ties by y
for chain in (points, reversed points)
  half ← []
  for q in chain
    while |half| > 1 and cross(half[−2], half[−1], q) ≤ 0
      pop half
    push q onto half
return lower[0..−2] ++ upper[0..−2]
```

## Complexity

Two passes, each pushing every point once and popping it at most once: 2*n* pushes and at most 2*n* pops, so the hull building is linear. The sort is O(*n* log *n*) and dominates, and the two chains hold at most *n* points between them, so space is O(*n*). Given points already sorted by *x* — a common case — the whole thing is linear.

## When to use

By default. It is shorter than Graham's scan, needs no angles, and reuses a sort you may already have. It is also the easier of the two to make numerically robust.

## Pitfalls

The same collinear question: popping on `≤ 0` drops points along an edge, as here, and `< 0` keeps them. Forgetting to drop the shared endpoints duplicates two corners. And the two halves must use the same comparison, or they will not meet.
