# Tarjan: strongly connected components

## Intuition

Two nodes share a strongly connected component when each can reach the other. The components partition the nodes, and collapsing each to a point leaves a graph with no cycles.

Tarjan finds them in one depth-first search using two numbers per node. The discovery number `d` says when the search first reached the node; the low-link is the smallest discovery number its subtree can reach, using tree edges and at most one edge back into the part still being explored. A node keeps its own discovery number as its low-link only when nothing beneath it reaches anything earlier — exactly the condition for being the root of a component.

A stack holds every node discovered but not yet placed, which is what "still being explored" means; when a root is found, the nodes above it on the stack are its component. On the canvas, watch a low-link drop as a back edge is followed.

## Pseudocode

```text
procedure TARJAN(graph)
  time ← 0; stack ← []; components ← []
  procedure DFS(u)
    d[u] ← low[u] ← time; time ← time + 1
    push(stack, u); onStack[u] ← true
    for each v in neighbours(u)
      if v is undiscovered
        DFS(v)
        low[u] ← min(low[u], low[v])          // through the subtree
      else if onStack[v]
        low[u] ← min(low[u], d[v])            // back edge into this component
    if low[u] = d[u]                          // u is a root
      pop nodes down to and including u, clearing onStack, into one component
  for each s in nodes
    if s is undiscovered then DFS(s)
  return components
```

## Complexity

Every node is entered once and every edge read once from its tail, so time is O(V + E) in every case. Space is O(V): two numbers per node, the stack of open nodes, and the recursion.

## When to use

- Condensing a directed graph into its acyclic skeleton: scheduling, dependency analysis, two-satisfiability.
- Whenever one pass matters: Kosaraju needs two searches and a reversed copy.
- Use Kosaraju when its two-pass argument is easier to justify.

## Pitfalls

- Forgetting to clear `onStack` when a component is popped leaves finished nodes looking open, which does merge components.
- An edge into a finished component must be ignored; the `onStack` test is what tells it from a back edge.
- The recursion runs as deep as the longest path, so large graphs want the explicit-stack form.
