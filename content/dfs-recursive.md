# Depth-first search (recursive)

## Intuition

Depth-first search follows one path as far as it goes before backing up. The recursive form uses the call stack to remember where to return, and stamps timestamps that expose the graph's structure.

Each node is white until discovered, grey while its call is open, black once every neighbour is handled. An edge to a white node is a tree edge and triggers recursion. In a directed graph, an edge to a grey node points to an ancestor still on the stack: a back edge, which signals a cycle. On an undirected graph the edge back to the parent is also grey and must be skipped.

On the canvas, the grey nodes form a chain from the root to the current node: the recursion stack. Finish times are stamped as it unwinds.

## Pseudocode

```text
procedure DFS(graph, u, state)
  colour[u] ← grey
  discover[u] ← time; time ← time + 1
  for each v in neighbours(u)
    if colour[v] is white
      add (u, v) to tree
      DFS(graph, v, state)
    else if colour[v] is grey
      add (u, v) to back
  colour[u] ← black
  finish[u] ← time; time ← time + 1
```

## Complexity

Every node is coloured grey once and black once, and each adjacency list is scanned once, giving O(V + E) for best, average and worst alike; shape changes the order, not the work. Space is O(V) for the colour and timestamp maps plus a recursion stack as deep as the longest grey chain, which reaches V on a path.

## When to use

- Detecting cycles in directed graphs via back edges.
- Finish times for topological sort or strong components.
- Use BFS when shortest hop counts are wanted.
- Use the iterative form on very deep graphs.

## Pitfalls

- Edges to black nodes are forward or cross edges, not cycles.
- One call covers only the reachable part; loop over all nodes.
- Long paths overflow the call stack.
- Neighbour order determines the tree; other orders give other valid trees.
