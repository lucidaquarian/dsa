# Heavy-light decomposition

## Intuition

A segment tree answers a range query on an array quickly. A tree path is not a range, so the trick is to cut the tree into a few paths and lay each out as an array.

Root the tree. From every node, one child carries at least as much of the subtree as any other: call the edge to it *heavy*, and every other edge *light*. Each node has at most one heavy edge going down, so the heavy edges link into disjoint downward chains and every node sits on exactly one — a node with no heavy edge above it starts a chain of its own.

Now the bound. Step down a light edge from a node whose subtree holds `s` nodes. The light child holds no more than the heavy one beside it, so at most half of what is below, fewer than `s / 2`. Sizes shrink from n to 1, so a root-to-node path can cross at most ⌊log₂ n⌋ light edges, and so meets at most that many chains.

A path query then climbs a whole chain at a time, crossing one light edge between chains, until both ends share one.

## Pseudocode

```text
procedure DECOMPOSE(tree, root)
  for v in postorder(tree, root)
    heavy[v] ← the child with the largest subtree
  for v in preorder(tree, root)
    head[v] ← head[parent[v]] if v is heavy[parent[v]] else v

procedure QUERY(a, b)
  while head[a] ≠ head[b]
    if depth[head[a]] < depth[head[b]] then swap a, b
    combine the stretch head[a] .. a, then a ← parent[head[a]]
  combine the stretch between a and b
```

## Complexity

Building it is two passes, O(n). A query crosses at most ⌊log₂ n⌋ light edges, so it touches O(log n) chains; with a segment tree over each chain that is O(log² n) per query.

## When to use

- Path updates and path queries on a static tree shape: maximum edge on a route, sum along a path.
- A cheaper alternative to link-cut trees when the tree shape never changes.

## Pitfalls

- Heavy means the largest *subtree*, not the nearest or the first child. Any other choice still covers every node with chains and still answers queries — only the light-edge count gives it away.
- The query lifts whichever end has the deeper chain *head*. Comparing the ends' own depths instead can loop.
- Lay each chain out from its head downwards, or its positions are not contiguous and the range query is wrong.
