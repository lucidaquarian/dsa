# Line segment intersection (sweep line)

## Intuition

Given n segments, which pairs cross? Testing every pair is n(n − 1)/2 orientation tests. The
interesting question is what to do when crossings are rare.

Imagine a vertical line sweeping left to right. At any moment it crosses some subset of the
segments, and those can be kept in order of height. The key observation: two segments can only
cross if, just before they do, they are **neighbours** in that order. Anything between them would
have to be crossed first. So instead of every pair, only neighbouring pairs are ever tested.

Neighbours change at three kinds of event. A segment begins: insert it and test it against the
segments now directly above and below. A segment ends: remove it, and test the two it was sitting
between, which have just become neighbours. Two segments cross: report it, swap them in the height
order — past the crossing they are the other way round — and test each against its new neighbour.

The predicate "do these cross" is four orientation tests on integer coordinates, so it is exact.
Only the position of a crossing is computed with division, and that is used to place a dot and
order two events, never to decide whether a crossing happened.

## Pseudocode

```
events = all endpoints, sorted by x
while events remain:
  take the leftmost
  left endpoint:  insert; test against the neighbour above and below
  right endpoint: test its two neighbours against each other; remove
  crossing:       report; swap the pair; test each against its new neighbour
```

## Complexity

There are 2n endpoint events and one per crossing, k of them. Each does a constant number of
tests, but on plain arrays the splices cost O((n + k)²), against the O(n²) of every pair.
The sweep tests fewer pairs only when k is small: with k near n²/2 it tests as many pairs
plus bookkeeping, and at the sizes on screen it often tests more pairs than the naive check.
Both counts are reported so the comparison is visible rather than claimed.

## When to use

Map overlays, collision detection between many objects, and as the first example of the sweep
technique, which turns a two-dimensional problem into a one-dimensional one that changes over time.

## Pitfalls

Vertical segments have no single height at a given x; shared endpoints and three-way crossings
break the ordering. Real implementations handle these; this page assumes them away and generates
inputs in general position.
