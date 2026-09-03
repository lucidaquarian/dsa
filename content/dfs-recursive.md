# Depth-first search (recursive)

## Intuition

Depth-first search follows one path as far as it goes before backing up. The recursive form uses the call stack to remember where to return, and stamps two timestamps per node that expose the graph's structure.

Each node passes through three colours: white until discovered, gray while its call is open, black once every neighbour is handled. An edge to a white node is a tree edge and triggers recursion. An edge to a gray node points to an ancestor still on the stack: a back edge, which signals a cycle.

On the canvas, the gray nodes form a chain from the root to the current node. That chain is the recursion stack; finish times are stamped as it unwinds.

## Pseudocode

```text
procedure DFS(graph, u, state)
  colour[u] ← gray
  discover[u] ← time; time ← time + 1
  for each v in neighbours(u)
    if colour[v] is white
      add (u, v) to tree
      DFS(graph, v, state)
    else if colour[v] is gray
      add (u, v) to back
  colour[u] ← black
  finish[u] ← time; time ← time + 1
```

## Complexity

Every node is coloured gray once and black once, and each adjacency list is scanned once, giving O(V + E) for best, average and worst alike; graph shape changes the visiting order, not the total work. Space is O(V) for the colour and timestamp maps plus a recursion stack as deep as the longest gray chain, which reaches V on a path.

## When to use

- Detecting cycles in directed graphs via back edges.
- Finish times for topological sort or strongly connected components.
- Use BFS when shortest hop counts are wanted.
- Use the iterative form on graphs deep enough to overflow the stack.

## Pitfalls

- Edges to black nodes are forward or cross edges, not cycles.
- One call covers only the reachable part; loop over all nodes for a forest.
- Recursion depth equals path length, so long paths overflow.
- Neighbour order determines the tree; different orders give different valid results.
