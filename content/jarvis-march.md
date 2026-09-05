# Jarvis's march

## Intuition

Gift wrapping. Hold a string at a point you know is on the hull — the lowest one — and swing it round until it catches on another point. That point is the next corner. Move the string to it and swing again, until you arrive back where you started.

Swinging is an orientation test. From the current corner *p*, guess any other point *q*, then look at every remaining point *r*: if *r* lies to the right of the ray *p* → *q*, then *q* was not far enough round and *r* becomes the guess. When the sweep finishes, nothing is right of *p* → *q*, so *q* is a hull vertex. Ties — points on the same ray — go to the farther one, which drops the points lying along a hull edge and keeps corners only.

Nothing is sorted, and nothing is remembered between corners. The march produces the hull one vertex at a time, in order, and stops as soon as it closes.

## Pseudocode

```text
p ← lowest point, ties leftmost
repeat
  append p to hull
  q ← any point other than p
  for r in points
    if cross(p, q, r) < 0 or (cross(p, q, r) = 0 and |pr| > |pq|)
      q ← r
  p ← q
until p = start
return hull
```

## Complexity

One full sweep of *n* points buys exactly one corner, so the cost is O(*n*·*h*) where *h* is the number of hull vertices — output-sensitive, which the sorting hulls are not. With four corners among a thousand points that is four sweeps and beats O(*n* log *n*) comfortably. With every point a corner, *h* = *n* and it degrades to O(*n*²). Space is O(*h*).

## When to use

When the hull is known to be tiny relative to the input, or when the points arrive in a stream you cannot afford to sort. It is also the easiest hull to write from memory.

## Pitfalls

The cost is unbounded in advance: you cannot tell *h* until you have paid for it. Degenerate input where many points share a ray needs the distance tie-break, or the march can loop forever between two collinear points. And if the orientation test is inconsistent — floating point again — the wrap may never return to its start.
