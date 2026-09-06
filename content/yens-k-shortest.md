# Yen's k shortest paths

## Intuition

The shortest route is one answer. Often you want a few: the second and third best, in case the
first is blocked, unpleasant, or already full. Listing every path and sorting is hopeless, since
the number of paths grows exponentially with the graph.

Yen's insight is that the second-shortest path shares a prefix with the shortest and then leaves
it. So take the shortest path and, at each node along it in turn, ask: what is the best way from
here to the destination that does not immediately repeat what the shortest path did? Keep the
prefix up to that node fixed, forbid the step every path already found took out of it, forbid the
nodes already used by the prefix so the result cannot loop, and run one shortest-path search on
what remains. Each branch point yields one candidate; the cheapest candidate becomes the next
answer, and the process repeats from it.

Nothing is enumerated. Each new path costs about one shortest-path search per node on the
previous one.

## Pseudocode

```
A = [shortest path from s to t]
B = []
repeat k - 1 times:
  for each node i along A.last:
    root = A.last up to i
    ban the edges out of i used by paths sharing that root
    ban the nodes of root before i
    tail = shortest path from i to t
    if tail: B.push(root + tail)
  if B empty: stop
  A.push(cheapest of B, removed from B)
```

## Complexity

Each of the k rounds runs up to V shortest-path searches, each O((V + E) log V), so
O(k V (V + E) log V). Space is O(kV + E) for the answers and the candidates.

## When to use

Route alternatives in navigation, backup circuits in a network, and any ranking problem where the
best answer alone is too brittle to act on.

## Pitfalls

Forgetting to ban the root's nodes yields paths that revisit a node, which are cheaper and not
loopless. Forgetting to ban the earlier branch edges yields the same path twice. And candidates
must be kept between rounds — a candidate rejected now can win later.
