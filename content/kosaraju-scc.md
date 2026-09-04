# Kosaraju: strongly connected components

## Intuition

Kosaraju finds the same components as Tarjan with an argument that is easier to see: two ordinary depth-first searches, and the observation that reversing every edge leaves the components unchanged, because a round trip stays a round trip when both directions flip.

The first pass records the order nodes finish in. The last node to finish sits in a component that nothing outside it can reach into.

The second pass walks the reversed graph in reverse finishing order. Following edges backwards from the latest finisher reaches exactly the nodes that can reach it, and by that ordering only its own component is still unassigned, so each search peels off one component.

On the canvas, watch the finishing numbers appear, then the second pass sweep the same graph with every arrow read the other way.

## Pseudocode

```text
procedure KOSARAJU(graph)
  order ← []
  procedure DFS1(u)
    seen[u] ← true
    for each v in neighbours(u)
      if not seen[v] then DFS1(v)
    append u to order                    // finished
  for each s in nodes
    if not seen[s] then DFS1(s)

  reversed ← graph with every edge flipped
  procedure DFS2(u, component)
    assigned[u] ← true; append u to component
    for each v in neighbours of u in reversed
      if not assigned[v] then DFS2(v, component)

  for each u in order reversed
    if assigned[u] then continue
    component ← []; DFS2(u, component); append component to components
  return components
```

## Complexity

Both passes are plain depth-first searches and reversing the graph is another O(V + E), so time is O(V + E) in every case. Space is O(V + E): the reversed lists dominate, plus O(V) for the order and the recursion.

## When to use

- When the two-pass argument is the point: it is the version most people find easiest to justify.
- When the reversed graph is at hand, or you want the components in topological order of the condensation, which is the order the second pass finds them in.
- Use Tarjan when one pass and no reversed copy matter.

## Pitfalls

- Taking the finishing order rather than its reverse merges components together.
- Recording nodes when first seen rather than when finished breaks the argument entirely.
- Build the reversed graph once: rebuilding it per node turns the cost quadratic.
