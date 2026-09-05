# Biconnected components

## Intuition

Ask which edges are stuck together: two edges share a block when some cycle uses both. That relation splits the **edges** into classes, not the nodes. A node can belong to several blocks, and the nodes that do are exactly the articulation points — the blocks meeting there are held together by nothing else.

The same depth-first search that finds articulation points finds the blocks, with one addition: a stack of edges. Push every edge the moment it is walked. Because the search walks a block's edges consecutively, the edges of a block are always adjacent on that stack.

The signal to cut is the articulation test itself. When a child `v` of `u` cannot reach above `u`, nothing still to come can join a cycle with what was pushed since the edge `u–v`. Pop down to that edge: the popped run is a block.

## Pseudocode

```text
procedure BLOCKS(graph)
  time ← 0; stack ← []; blocks ← []
  procedure DFS(u, incoming)
    d[u] ← low[u] ← time; time ← time + 1
    for each edge e = (u, v)
      if e = incoming then continue
      if v is discovered
        if d[v] < d[u] then push e            // a back edge, pushed from below only
        low[u] ← min(low[u], d[v])
      else
        push e                                 // a tree edge
        DFS(v, e)
        low[u] ← min(low[u], low[v])
        if low[v] ≥ d[u]
          pop edges down to and including e as one block
  for each s in nodes
    if s is undiscovered then DFS(s, none)
  return blocks
```

## Complexity

Each edge is pushed once and popped once, so all the stack work is O(E). The search visits each node once and considers each edge from both ends, which is O(V + E) and dominates. Space is O(V + E): two numbers per node, and a stack that holds every edge at once on a graph that is a single block.

## When to use

- Finding the parts of a network that survive any single node failure.
- Building the block-cut tree, which answers many connectivity questions at once.

## Pitfalls

- Pushing a back edge from both ends, which puts one edge in two blocks.
- Skipping the parent *node* rather than the parent *edge*: a second edge to the parent is a genuine back edge.
- Expecting the blocks to partition the nodes. They do not, and the shared nodes are the interesting ones.
