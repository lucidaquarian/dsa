# Segment tree

## Intuition

A plain array answers "what is `a[i]`?" instantly and "what is the sum of `a[l..r]`?" slowly; a
prefix-sum array reverses that. A segment tree refuses to choose. It keeps the array in its leaves
and, above them, one node per contiguous slice, each holding the sum of the slice beneath it.
Halving at every level gives about `2n` nodes and `log n` levels.

Any range can be cut into a handful of these ready-made slices. From the root, every node meets one
of three cases: its slice lies outside the range, so the whole subtree
is dropped in a single test; it lies inside, so the stored total is taken without ever opening the
node; or it straddles an edge, and both children have to be asked. Only straddling costs anything, and
that is rare.

A point update is the same shape backwards: overwrite the leaf, then re-add the children on the
way up. No other node can have changed.

## Pseudocode

```
query(node, lo, hi, l, r):
  if r < lo or hi < l:      return 0            # disjoint
  if l <= lo and hi <= r:   return sum[node]    # covered
  mid = (lo + hi) / 2
  return query(left, lo, mid, l, r) + query(right, mid+1, hi, l, r)

update(node, lo, hi, i, v):
  if lo == hi: sum[node] = v; return
  mid = (lo + hi) / 2
  if i <= mid: update(left, lo, mid, i, v) else update(right, mid+1, hi, i, v)
  sum[node] = sum[left] + sum[right]
```

## Complexity

Build touches each of the `2n − 1` nodes once: linear. An update walks one root-to-leaf path, one
node per level, so it costs the height, `log n`. For a query, count the straddling nodes:
at any level the range has two ends, and only a node containing an end can be split. At most two
nodes per level are opened, so a query is `O(log n)` however wide the range. Storage is `O(n)`.

## When to use

When reads and writes are interleaved and both must be fast, and when the combining operation is
associative: sums, minima, maxima, greatest common divisors.

## Pitfalls

Rebuilding the tree after every write throws away the whole point. Forgetting the disjoint test
turns a logarithmic walk into a full sweep. And the operation must be associative: a node cannot
know in what order its children merged.
