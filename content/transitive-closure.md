# Transitive closure (Warshall)

## Intuition

Which nodes can reach which, by any path at all? A search from every node answers it in O(V·(V + E)) and is often the right choice. Warshall's algorithm answers it differently, and the difference is worth seeing.

It is Floyd-Warshall with the arithmetic thrown away: no distances to add and compare, only "is there a route", so plus becomes and, less-than becomes or. The triple loop is identical.

The outer loop is the one that matters, and not the one people expect: it ranges over *intermediate* nodes, not starts or ends. After the k-th round the matrix records exactly the routes using only the first k nodes as stepping stones. Growing k by one asks each pair a single question — can i reach k, and k reach j? Nothing is traced out; the two halves are already known.

That ordering is what makes one pass enough. Putting the intermediate loop innermost gives an algorithm that is simply wrong, in a way that still produces a plausible matrix: some routes found, others missed, depending on the numbering.

The diagonal is set at the start because a node reaches itself by a path of length zero. That is not a special case bolted on: without it a node with no self-loop would be recorded as unable to reach itself, and compositions through it lost.

## Pseudocode

```text
procedure CLOSURE(n, edge)
  reach ← copy of edge
  for i : reach[i][i] ← true      // a path of length zero
  for k                           // intermediate node — outermost
    for i
      for j
        if reach[i][k] and reach[k][j] then reach[i][j] ← true
  return reach
```

## Complexity

O(V³) time and O(V²) space, whatever the number of edges. A search from every node is O(V·(V + E)) — better on sparse graphs, worse on dense ones. The matrix form also wins when the answer is wanted as a matrix, and packs into V² bitset words, which is fast in practice.

## When to use

Precomputing reachability for repeated queries, dependency analysis where "does this eventually depend on that" is asked often, and as the boolean core of Floyd-Warshall when distances are not needed.

## Pitfalls

The loop order: `k` must be outermost, and putting it innermost gives a wrong answer that still looks like a reachability matrix. Forgetting the diagonal loses paths through a node to itself. And on an undirected graph the closure is just the connected components, so this is far more work than a union-find.
