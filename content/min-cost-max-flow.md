# Min-cost max flow (SPFA)

## Intuition

Every arc carries two numbers: how much it can take, and what a unit costs to send along it. Among all flows of the largest possible value, we want the cheapest.

Augment as usual, but along the cheapest route rather than the shortest or the first found. The invariant is that after each augmentation the flow is the cheapest one of its size, so sending one more unit as cheaply as possible keeps it cheapest — and when no route is left it is both maximum and minimum-cost.

The catch is the residual network. A partner arc undoes flow, so it refunds what that flow cost: its price is the negative of the arc it reverses. Negative weights are unavoidable, and Dijkstra cannot be trusted on them, so the search is SPFA — Bellman-Ford driven by a queue of nodes whose distance just improved. No negative cycle ever appears, because a flow that is cheapest for its size has none.

## Pseudocode

```text
procedure MIN-COST-MAX-FLOW(g, s, t)
  flow ← 0; cost ← 0
  loop
    dist, from ← SPFA(g, s)          // over arcs with room left, using arc costs
    if t is unreachable then return (flow, cost)
    spare ← min residual capacity along the route from s to t
    push spare along that route, refunding cost on each partner arc
    flow ← flow + spare
    cost ← cost + spare × dist[t]
```

## Complexity

Each augmentation saturates at least one arc, so with integer capacities a flow of value `F` needs at most `F` of them. One SPFA is O(V·E) in the worst case and much less in practice, giving O(F·V·E). Reduced costs carried from the previous run let Dijkstra do each search in O(E log V), which is the version to reach for when `F` is large. Space is O(V + E).

## When to use

- Assignment and transport problems: the cheapest way to move a fixed amount.
- Matchings weighted by cost, once phrased as a unit-capacity flow.
- With equal costs, drop them and use a plain max-flow method instead.

## Pitfalls

- Taking the shortest route by arc count. The flow stays maximum and only the cost comes out wrong, which is easy to miss.
- Forgetting to price a partner arc at minus the original, which makes undoing flow look free.
- Using Dijkstra directly on the residual costs; without potentials it is simply wrong.
