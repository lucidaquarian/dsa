# Bidirectional BFS

## Intuition

A breadth-first search from one end reaches everything within d steps — roughly b^d nodes for branching factor b. Almost all of it is wasted: the goal sits at distance d, and the search explored a whole ball of that radius to find it.

Start a second search from the goal. Each need only reach halfway, so together they touch about 2·b^(d/2) nodes rather than b^d. That is not a constant-factor saving — it halves the exponent, which on a wide graph decides whether the search is feasible at all.

The rule that makes it work is to always expand the *smaller* frontier. Left alone one side can be much bushier and run away, and the saving evaporates: neither side may grow past halfway. Strict alternation is simpler and usually fine; expanding the smaller is better and no harder.

Stopping is subtler than it looks. The searches meeting does not immediately give a shortest path: a node touched by both gives *a* path, not necessarily the best. For unweighted BFS, expanding whole layers and checking for contact as each neighbour is generated does give the true distance — hence layers rather than one mixed queue.

The method needs the goal known in advance, which rules it out whenever the search is for something rather than somewhere.

## Pseudocode

```text
procedure BIDIRECTIONAL_BFS(g, s, t)
  front ← {s} ; back ← {t}
  seenFront ← {s:0} ; seenBack ← {t:0}
  while both non-empty
    if |front| > |back| then swap sides    // expand the smaller
    next ← {}
    for u in front, for v in neighbours(u)
      if v ∈ seenBack : return seenFront[u] + 1 + seenBack[v]
      if v ∉ seenFront : seenFront[v] ← seenFront[u]+1 ; next.add(v)
    front ← next
  return "no path"
```

## Complexity

O(b^(d/2)) nodes touched against O(b^d) one-sided, and O(V + E) at worst. Space is the same trade: two frontiers, each far smaller than the one would have grown.

## When to use

Long paths in wide graphs with both ends known — degrees of separation, word ladders, puzzles with a known solved position, routing between two named points.

## Pitfalls

Stopping at the first touch without finishing the layer can return a path that is not shortest. The two searches need separate visited maps, since a node reached from both ends is the signal being waited for. On a directed graph the backward search walks the transpose. And with weights this needs Dijkstra from both ends and a more careful stopping rule.
