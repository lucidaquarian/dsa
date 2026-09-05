# Max flow: Dinic

## Intuition

Edmonds-Karp finds one shortest augmenting route, sends what it can, and searches again. Dinic's observation is that a single breadth-first search reveals many shortest routes at once, and throwing that away after using one is wasteful.

So each **phase** starts by labelling every node with its distance from the source, over arcs that still have room. That labelling is the *level graph*. Flow is then pushed only along arcs stepping from level *k* to level *k* + 1 — never sideways, never back. Every route through it is therefore of shortest length, so no search is needed: any downward walk to the sink is already shortest.

Push along such routes until none remains. That is a **blocking flow**: not the maximum flow, just one where every remaining downward route has a saturated arc on it.

The payoff is a bound. After a blocking flow the sink is strictly further from the source — every shortest route was broken, so the next must be longer. Distance can only grow to *V* − 1, so there are at most *V* − 1 phases, whatever the capacities. Ford-Fulkerson has no such bound.

One detail earns most of the speed inside a phase. When a walk reaches a node from which nothing leads onward, that node is struck off for the rest of the phase. Without it the same dead branch is re-walked on every later route and the phase degrades to a plain search — the answer stays right and only the cost changes, which is why the page counts dead-end reports.

## Pseudocode

```text
repeat
  level ← BFS distances from s over arcs with room
  if t unlabelled: stop — the labelled nodes are a minimum cut
  repeat                                    // blocking flow
    walk down from s taking only level k → k+1 arcs
    if the walk reaches t: push its bottleneck along it
    else: strike off the node it stalled at
  until no walk reaches t
```

## Complexity

O(V²·E) in general: at most *V* phases, each blocking flow costing O(V·E). On unit-capacity networks it drops to O(E·√E), which is why it is the standard choice for bipartite matching.

## When to use

The default max-flow algorithm for anything larger than a textbook example, and the basis of Hopcroft-Karp for matching.

## Pitfalls

Rebuilding the level graph mid-phase, which breaks the distance argument. Following an arc to the same or a lower level. And forgetting to strike off dead ends, which is correct but quietly quadratic.
