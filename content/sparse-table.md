# Sparse table

## Intuition

Precompute the answer for every block whose length is a power of two. Cell `[k][i]`
holds the minimum of `a[i .. i + 2^k - 1]`, and each row is read off the row above:
a block of eight is two blocks of four side by side, so one comparison fills a cell.

Answering a query then looks impossible — an arbitrary span is not a power of two.
The trick is to stop insisting the blocks be disjoint. Take `k` as large as fits, and
lay one block against each end of the span. Since `2^k` is more than half the span,
the two blocks meet and overlap in the middle, covering every index with no gap. The
shared stretch is read twice, which for a minimum costs nothing: `min(x, x)` is `x`.

That is also the limit. Overlapping is only safe for an idempotent operation —
minimum, maximum, gcd, bitwise and. Add the same two blocks and the overlap is
counted twice, so sums need a Fenwick or segment tree instead.

## Pseudocode

```
build(a):
  table[0] = a
  for k = 1 while 2^k <= n:
    for i = 0 while i + 2^k <= n:
      table[k][i] = min(table[k-1][i], table[k-1][i + 2^(k-1)])

query(l, r):
  k = floor(log2(r - l + 1))
  return min(table[k][l], table[k][r - 2^k + 1])
```

## Complexity

Row `k` has about `n` cells and there are `log n` rows before the blocks outgrow the
array, so building costs `n log n` comparisons and the table occupies `n log n`
numbers. A query reads two cells and compares them, whatever the span: two array
lookups and one comparison, so `O(1)`. Nothing amortised, nothing recursive.

## When to use

When the array never changes and the operation is idempotent. Then no other structure
answers faster. One update invalidates most of a column and the table has to be
rebuilt, so anything mutable belongs in a segment tree.

## Pitfalls

Using `ceil` rather than `floor` for `k` overruns the span. Recomputing `log2` per
query with floating point is both slow and, at exact powers of two, occasionally
wrong — precompute the logarithms in a small array.
