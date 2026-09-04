# Max flow: Edmonds-Karp

## Intuition

Ford-Fulkerson leaves one thing open: which route to send flow along. Edmonds-Karp closes it with the simplest rule available — always take a route with the fewest arcs, found by breadth-first search over the arcs that still have spare capacity.

That one change removes the capacities from the running time. The distance from the source to any node, counted in residual arcs, never decreases as rounds go by; and each round fills at least one arc on the chosen route, which can only return to play once that distance has grown. Each arc is therefore filled O(V) times, giving O(V·E) rounds at O(E) each.

The difference is easy to see. The network that ruins the naive method — two fat pipes joined by a thin one — is fixed here, because the two-arc routes are found before the three-arc route through the thin middle. Watch the search spread outwards a layer at a time, and the chosen route grow longer as the short ones fill.

## Pseudocode

```text
procedure EDMONDS-KARP(graph, s, t)
  total ← 0
  loop
    prev ← breadth-first search from s over arcs with spare capacity
    if t was not reached then return total
    path ← follow prev back from t to s
    spare ← the smallest spare capacity on the path
    for each arc (u, v) on the path
      left(u, v) ← left(u, v) − spare
      left(v, u) ← left(v, u) + spare
    total ← total + spare
```

## Complexity

O(V·E²): O(V·E) rounds, each a breadth-first search costing O(E). The bound holds whatever the capacities are, and does not need them to be whole numbers. Space is O(V + E). In practice it finishes far sooner than the bound suggests.

## When to use

- The default choice when a max flow is needed and the network is not enormous.
- Dinic's algorithm groups rounds by distance and reaches O(V²·E), or O(E·√V) on unit capacities, which matters for bipartite matching.
- The final residual network is where the minimum cut is read from, so this is usually the first half of that job.

## Pitfalls

- Breadth-first search must run over the residual arcs, partners included, not the original ones.
- Rebuild the search each round: the distances change as arcs fill.
- Fewest arcs, not cheapest — this is a shortest-path rule about hops, and weights play no part in it.
