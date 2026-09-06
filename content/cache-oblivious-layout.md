# Cache-oblivious layout

## Intuition

A search tree's cost is usually counted in comparisons, but on real hardware the cost is in *memory
blocks fetched*. Memory arrives a block at a time — a cache line, a disk page — so what matters is
how many distinct blocks a root-to-leaf walk touches.

That depends entirely on where the nodes sit in memory. Level by level, the top of the tree is
packed together and the bottom is spread across the whole array, so a deep search fetches a fresh
block for nearly every step near the leaves. In order, a walk alternates between distant halves and
is worse still.

The van Emde Boas layout does better without being told the block size. Cut the tree in half by
height. Store the top half contiguously, then each bottom subtree contiguously after it, and lay
out each of those pieces the same way. Now recursion size shrinks geometrically, so whatever B
turns out to be, some level of the recursion produces pieces of about B nodes — and each of those
pieces is one block holding a whole run of the search path.

That is what "cache-oblivious" means: the layout mentions no B, and is within a constant factor of
optimal for every B at once, and therefore for every level of a memory hierarchy simultaneously.

## Pseudocode

```
vebLayout(tree of height h):
  if h == 1: return [root]
  top = ceil(h / 2); bottom = h - top
  out = vebLayout(top part)
  for each subtree hanging below the top part:
    out += vebLayout(that subtree, height bottom)
  return out
```

## Complexity

A root-to-leaf search touches O(log_B n) blocks under the van Emde Boas layout, against O(log n)
under level order once the tree is deeper than a block. Building the layout is O(n). Comparisons
are log n either way — the layout changes only what memory has to be moved.

## When to use

Large search structures that do not fit in cache, and B-tree alternatives where the block size is
unknown or there are several of them: L1, L2, and the disk all at once.

## Pitfalls

At small n it shows nothing, and this page draws fifteen nodes: the difference is one block, or
none. The bound is asymptotic. Also the layout assumes a static tree — inserting into it means
rebuilding, which is why the dynamic version needs a packed-memory array underneath.
