# Rerooting DP on trees

## Intuition

Some questions have an answer for every node taken as the root: the total distance to all other nodes, or the depth of the deepest one. Answering them separately is one sweep per root, and the page counts both routes so the gap is visible rather than claimed.

The saving comes from noticing that neighbouring roots see almost the same tree. Root at a node and walk upwards, so every node learns its own subtree's answer. Then walk downwards: a child already knows everything below it, and the only thing it is missing is the view from above — which its parent knows, minus the part the parent got from the child.

That subtraction is the whole trick. For distances, the parent's total contains one trip into the child's subtree for every node in it; strip that out, and what remains is the answer for the rest of the tree seen from the parent. Move it down one edge and each of those nodes gets one step further away.

## Pseudocode

```text
procedure REROOT(tree, root)
  for v in postorder(tree, root)          // children before parents
    size[v] ← 1 + Σ size[c]
    down[v] ← Σ (down[c] + size[c])       // one extra edge per node below c
  all[root] ← down[root]
  for v in preorder(tree, root)           // parents before children
    for c in children(v)
      rest ← all[v] − (down[c] + size[c]) // remove the child's own contribution
      all[c] ← down[c] + rest + (n − size[c])
  return all
```

## Complexity

Each pass touches every node once and every edge once, so the work is 2n visits: linear, and independent of the tree's shape. The naive route runs one sweep per root, n sweeps of n nodes, so n² visits. Space is O(n) for the two tables.

## When to use

- Any per-root aggregate over a tree: total distance, eccentricity, subtree counts, weighted sums.
- Whenever the combining step has an inverse, so the child's share can be removed from the parent's.

## Pitfalls

- Forgetting to strip the child's contribution double-counts that side, and every answer below it drifts.
- Combining functions without an inverse — maximum, for instance — cannot simply be subtracted; keep the best two children instead and take whichever is not the child in question.
- The downward pass must run parents first, or a child borrows an answer that is not settled yet.
