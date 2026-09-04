# Minimum cut

## Intuition

A cut divides the nodes into two sides, one holding the source and one holding the sink. Its capacity is the total on the arcs crossing from the source's side to the sink's — the arcs you would have to sever to disconnect them. The minimum cut is the cheapest place to cut the network, which is another way of asking where its bottleneck is.

Every unit of flow has to cross every cut, so no flow can exceed the smallest cut. The surprise is that the two are always equal, and the proof is a recipe. Push flow until no route with spare capacity remains. Then take the set of nodes the source can still reach through arcs with something left, and cut between that set and everything else. Every arc leaving the set must be full, or its far end would have been reachable; every arc entering it must be empty, or the flow could be pushed back. So the crossing arcs carry exactly the flow, and their capacity equals it.

On the canvas, the two sides are coloured once the flow is maximum, and the crossing arcs are the full ones that stopped the search.

## Pseudocode

```text
procedure MIN-CUT(graph, s, t)
  run a max-flow algorithm on the graph
  side ← nodes reachable from s using arcs with spare capacity left
  return every arc (u, v) with u in side, v not in side, and capacity > 0
```

## Complexity

The cut itself is one search, O(V + E). The cost is the flow that comes first: O(V·E²) with Edmonds-Karp. Space is O(V + E).

## When to use

- Finding the weak point of a network: which links to widen, or which to remove to separate two parties.
- Image segmentation, project selection, and the many problems that reduce to separating two sets as cheaply as possible.
- For the cheapest cut between *every* pair, or with no source and sink named, use a global minimum cut method such as Stoer-Wagner instead.

## Pitfalls

- The reachable set must be found in the residual network, not the original one; using original arcs gives the wrong side.
- Only arcs leaving the set count. An arc coming back in is empty and contributes nothing.
- The minimum cut is not always unique, but every one of them has the same capacity.
- Partner arcs are not part of the answer; they exist only to let flow be undone.
