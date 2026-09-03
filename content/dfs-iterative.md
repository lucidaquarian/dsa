# Depth-first search (iterative)

## Intuition

Iterative depth-first search replaces recursion with an explicit stack. It visits nodes in the same preorder as the recursive version while keeping memory under the program's control.

The trick is when marking happens. A node is marked when popped, not pushed, so the stack may hold duplicates; the first copy to pop wins and the rest are skipped. Neighbours are pushed in reverse so the first neighbour sits on top and pops next, matching recursion.

On the canvas, watch the stack grow when a node with many unvisited neighbours is popped and shrink at dead ends. Nodes on the stack are not yet visited; they change only when they surface.

## Pseudocode

```text
procedure DFS-ITERATIVE(graph, start)
  order ← []
  visited ← {}
  stack ← [start]
  while stack is not empty
    u ← pop(stack)
    if u in visited then continue
    add u to visited
    append u to order
    for each v in reverse(neighbours(u))
      if v not in visited then push(stack, v)
  return order
```

## Complexity

Each node joins `visited` once and has its adjacency list scanned once, so useful work is O(V + E). Duplicate stack entries add at most one push per edge, which stays inside the bound, so best, average and worst are all O(V + E). Space is O(V) for the visited set and output; the stack may briefly exceed V through duplicates, each tied to an edge.

## When to use

- Deep graphs where recursion would overflow the call stack.
- Any preorder task: reachability, region marking, maze exploration.
- Use BFS when the shortest hop count matters.
- Use the recursive form when finish times or edge classes are needed.

## Pitfalls

- Marking on push gives a valid traversal but not depth-first preorder.
- Omitting the visited check after popping processes duplicates twice.
- Pushing neighbours in forward order reverses the sequence.
- Postorder is unavailable without extra bookkeeping on the stack.
