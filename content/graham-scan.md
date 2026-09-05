# Graham's scan

## Intuition

The convex hull is the shape an elastic band takes around a board of pins. Graham's scan finds it by making the pins into a single walk and then straightening it.

Start at the lowest point, breaking ties to the left. Nothing lies below it, so it is certainly a corner. Sort every other point by the angle it makes with that pivot; sweeping a ray anticlockwise now visits them in order, and walking that order traces a closed loop around the set — a loop with dents in it.

Push the points onto a stack in that order. Before each push, look at the top two: if the turn they make with the newcomer is not a left turn, the middle one is a dent, so pop it and look again. Only a left turn survives, and the invariant "the stack is always convex so far" is restored at every step.

Ties in angle are broken by distance, nearest first, so a point sitting between two others on the same ray is popped on the next push rather than needing a special case.

## Pseudocode

```text
p0 ← lowest point, ties leftmost
rest ← the others, sorted by angle around p0, ties nearest first
hull ← [p0]
for p in rest
  while |hull| > 1 and cross(hull[−2], hull[−1], p) ≤ 0
    pop hull
  push p onto hull
return hull
```

## Complexity

The sort is O(*n* log *n*). The scan looks like a nested loop, but each point is pushed exactly once and popped at most once, so the total pop work is at most *n*: the scan alone is linear. The sort therefore dominates, giving O(*n* log *n*) time and O(*n*) space for the stack.

## When to use

Whenever you want a hull and have nothing better to exploit. It is simple, cache-friendly and hard to get wrong once the tie-breaking is settled.

## Pitfalls

Collinear points. Popping on `≤ 0`, as here, drops points lying along a hull edge and keeps corners only; popping on `< 0` keeps them, and mixing the two conventions between algorithms makes two correct hulls disagree. Sorting by `atan2` rather than by cross product invites ties that compare unequal.
