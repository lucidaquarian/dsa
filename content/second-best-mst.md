# Second-best spanning tree

## Intuition

The minimum spanning tree is the cheapest way to connect everything. The second-best is the
cheapest way that is not that one — the answer to "what if this cable cannot be laid?"

The naive approach rebuilds: take each of the V − 1 tree edges out in turn, run the whole
spanning-tree algorithm on what is left, and keep the best result. That is V − 1 rebuilds.

There is a shorter way, and it comes from the cycle property. Any spanning tree other than the
minimum one uses at least one edge the minimum one left out. Put such an edge back and it closes
exactly one cycle: the edge itself, plus the unique tree path between its ends. To be a tree again
something on that cycle must go, and the cheapest choice is the heaviest edge on it — but not the
new edge itself, or nothing changed. So each left-out edge offers exactly one swap, and the best
of those swaps is the answer.

## Pseudocode

```
tree = minimum spanning tree
best = infinity
for each edge f not in tree:
  path = tree path between f's endpoints
  h = heaviest edge on path
  best = min(best, weight(tree) - weight(h) + weight(f))
```

## Complexity

One spanning-tree build, O(E log E), then one path walk per left-out edge, O(V) each, so
O(E log E + VE). Precomputing the heaviest edge on every tree path with binary lifting drops the
walk to O(log V) and the whole thing to O(E log V). Space is O(V + E).

## When to use

Network redundancy questions, and as a subroutine in sensitivity analysis: how much would the
cheapest connection cost if one link were unavailable.

## Pitfalls

The heaviest edge on the cycle may weigh exactly what the new edge weighs, in which case the
second-best tree ties with the minimum — that is a real answer, not a bug. Swapping an edge for
itself is not a swap. And the shortcut only holds for a tree that is already minimum: on any other
spanning tree the cycle argument says nothing about second place.
