# MST verification

## Intuition

Someone hands you a spanning tree and says it is minimum. Checking by rebuilding is easy but
misses the point: rebuilding tells you the answer, not why the tree in your hand is right or
wrong, and it costs a full sort of the edges.

The cycle property gives a local test instead. Add any edge the tree left out, and it closes
exactly one cycle. If that edge is cheaper than the heaviest edge on the cycle, swapping the two
gives a lighter spanning tree — so the tree was not minimum, and that pair of edges is the proof.
If no left-out edge is cheaper than the heaviest edge on the cycle it closes, no single swap
improves the tree, and for spanning trees that is enough: the tree is minimum.

The pleasant part is the shape of the answer. A failure comes with a witness anyone can check in
two comparisons, without trusting the checker at all.

## Pseudocode

```
for each edge f not in tree:
  path = tree path between f's endpoints
  h = heaviest edge on path
  if weight(f) < weight(h): report (f, h) and stop being convinced
report minimum
```

## Complexity

One path walk per left-out edge: O(V) each, O(VE) in total as written here. Komlós showed the
comparisons alone can be done in O(E), which makes verification strictly cheaper than
construction — the reason the problem is interesting at all. Space is O(V + E).

## When to use

Checking the output of a randomised or distributed spanning-tree algorithm, and inside
Karger–Klein–Tarjan's linear-time construction, which builds a candidate and then verifies it.

## Pitfalls

Comparing with less-than-or-equal instead of less-than reports ties as failures, and ties are
normal. A tree that spans nothing is not a spanning tree: check connectivity first. And a passing
result says minimum weight, not unique — several trees may share it.
