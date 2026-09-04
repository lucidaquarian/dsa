# Max flow: Ford-Fulkerson

## Intuition

A flow network is a set of pipes with capacities. Flow leaves a source, reaches a sink, and every node between passes on exactly what it takes in. How much can arrive at once?

The method is greedy with one repair. Find any route from source to sink whose arcs all have capacity to spare, send as much as the tightest allows, and repeat until no such route exists. Greedy alone gets stuck: an early route can commit flow to an arc a better arrangement needs empty. The repair is the residual network. Alongside every arc sits a partner pointing the other way, and sending `f` along an arc moves `f` of spare capacity onto that partner. A later route may travel the partner, cancelling part of the earlier decision rather than adding to it.

So the numbers on the canvas are not capacities but what is left of them, and the partner arcs record what can still be undone. When no route with spare capacity remains, the flow is maximum.

## Pseudocode

```text
procedure FORD-FULKERSON(graph, s, t)
  total ← 0
  loop
    path ← any route s → t whose arcs all have spare capacity
    if none exists then return total
    spare ← the smallest spare capacity on the path
    for each arc (u, v) on the path
      left(u, v) ← left(u, v) − spare        // use it up
      left(v, u) ← left(v, u) + spare        // and allow undoing it
    total ← total + spare
```

## Complexity

Each round costs O(E) to search. With whole-number capacities every round adds at least one to the flow, so there are at most `f` rounds and the bound is O(E·f) — proportional to the answer, not only to the network. That is why four arcs of capacity a million can take a million rounds if the routes are chosen badly. Space is O(V + E).

## When to use

- Small networks, or to see why residual arcs are needed at all.
- Choose the route breadth first and it becomes Edmonds-Karp, whose bound never mentions the capacities.
- With irrational capacities it may never terminate; the shortest-route rule fixes that too.

## Pitfalls

- Forgetting the partner arc leaves a greedy method that quietly returns too little.
- The bottleneck is the smallest spare capacity on the route, not the smallest original capacity.
- Any route will do for correctness, but which one you pick decides how long it takes.
