# Johnson's algorithm

## Intuition

Dijkstra is fast but refuses negative weights. Bellman-Ford accepts them but is slow. Floyd-Warshall answers every pair in *V*³ steps however few edges there are. Johnson's gets the best of all three: all pairs, negative weights allowed, and a cost that falls with sparsity.

The trick is to make the weights non-negative **without changing which path is shortest**. Give every node a number *h*, and rewrite each arc *u*→*v* as *w* + *h*(*u*) − *h*(*v*). Along any path the intermediate terms cancel — *h*(*b*) is subtracted where it was added — so every route from *a* to *b* changes by exactly the same *h*(*a*) − *h*(*b*). Their order is untouched, and the shortest stays shortest.

That leaves choosing *h*. It must satisfy *h*(*v*) ≤ *h*(*u*) + *w* for every arc — precisely the condition a shortest-distance function satisfies. So take *h* to be shortest distances. But from where? No single node need reach all the others.

Hence the virtual node. Add *q* with a zero-weight arc to every node, and let *h* be the distance from *q*. Nothing leads back into *q*, so it cannot create a path between two real nodes; it exists only to give every node a defensible number. One Bellman-Ford from *q* finds them all, and doubles as the negative-cycle check: if anything still shortens after a full sweep, no potential exists and no shortest path does either, so the algorithm stops rather than returning numbers it cannot justify.

Then Dijkstra runs from every node, and the shift is subtracted back off each answer.

## Pseudocode

```text
add q with a 0-weight arc to every node
h ← BELLMAN-FORD(q)              // or refuse: negative cycle
for each arc (u, v, w): w' ← w + h(u) − h(v)      // now w' ≥ 0
for each node s
  d ← DIJKSTRA(w', s)
  for each v: answer(s, v) ← d(v) − h(s) + h(v)
```

## Complexity

O(V·E) for the potential, then *V* runs of Dijkstra at O(E·log V) each: O(V·E·log V) overall. On a dense graph that is no better than Floyd-Warshall; on a sparse one it is far better.

## When to use

All-pairs shortest paths on a sparse graph that has negative arcs. With no negative arcs, skip the potential and just run Dijkstra *V* times.

## Pitfalls

Forgetting to subtract the shift: every number still looks plausible and every one is wrong. Adding arcs *into* *q*, which lets it carry real paths. And reweighting before checking for a negative cycle.
