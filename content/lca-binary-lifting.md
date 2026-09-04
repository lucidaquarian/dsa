# Lowest common ancestor (binary lifting)

## Intuition

Root a tree and any two nodes have a lowest common ancestor: the deepest node with both below it. Climbing a step at a time costs O(depth) — fine once, painful a million times.

Binary lifting pays up front instead. Each node remembers not just its parent but its ancestor 2 steps up, and 4, and 8 — every power of two. Each is cheap to derive from the last: the node 2^k up is the node 2^(k−1) up, twice.

A query has two halves. First make the nodes level: the deeper climbs by the gap read as binary, so 13 is jumps of 8, 4 and 1. Then, if still apart, climb together — largest jump first — but only where it lands them on *different* nodes. Refusing the jumps that unite them leaves the pair one step below the answer, so their shared parent is it.

On the canvas each node carries its depth and each jump its size. The pair asked about is the two ends of the longest path, so the answer is a real branch point.

## Pseudocode

```text
procedure BUILD(tree, root)
  for each node in an order where parents come first
    up[v][0] ← parent of v
    up[v][k] ← up[ up[v][k-1] ][k-1]        // 2^k up is 2^(k-1) up, twice

procedure LCA(a, b)
  make a the deeper, then lift it by the depth gap, bit by bit
  if a = b then return a                     // b was an ancestor of a
  for k from the largest jump down to 0
    if up[a][k] ≠ up[b][k] then a ← up[a][k]; b ← up[b][k]
  return up[a][0]
```

## Complexity

O(V log V) to build the tables and as much space to hold them; each query is O(log V). An Euler tour with a sparse table answers in O(1) after the same setup, at the cost of a less obvious construction.

## When to use

- Many ancestor queries on one tree: distances, path sums, "is x below y".
- Jumping to the k-th ancestor, which the same tables answer directly.
- For one or two queries, plain climbing is simpler and faster overall.

## Pitfalls

- The build needs parents settled before children; breadth-first order gives that.
- In the second half, jump only when the two land on *different* nodes; jumping when they agree can overshoot the answer.
- The tables describe one rooting. Re-root the tree and all of them are wrong.
