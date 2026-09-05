# Fenwick tree

## Intuition

A Fenwick tree, or binary indexed tree, is one array pretending to be two things at once. Cell `i`
holds not value `i` but the sum of a block of `i & -i` values ending at `i`, where `i & -i` is the
lowest set bit: cell 6 (binary 110) covers 5 and 6, while cell 8 covers all eight.

Those blocks nest, and the nesting is the tree. Cell `i` hands its block up to `i + (i & -i)`, the
next cell whose block swallows it, and following that link repeatedly visits exactly the cells
whose block contains index `i`. That is the update path.

Prefix sums run the other way. To total the first `q` values take cell `q`, step to `q - (q & -q)`,
which lands just below the block counted, and repeat until 0. Each step strips one set bit, so the
blocks tile `1..q` exactly: reading `7 = 111` costs three cells, `7`, `5–6` and `1–4`.

## Pseudocode

```
add(i, delta):                  # a[i] += delta
  for (; i <= n; i += i & -i) tree[i] += delta

prefix(i):                      # a[1] + ... + a[i]
  sum = 0
  for (; i > 0; i -= i & -i) sum += tree[i]
  return sum

build(a):                       # in place, one pass
  tree = [0, ...a]
  for i in 1..n: j = i + (i & -i); if j <= n: tree[j] += tree[i]
```

## Complexity

Adding the lowest set bit carries into higher bits and never leaves more set bits than it found;
subtracting it removes one outright. Either walk therefore takes at most as many steps as `n` has
bits: `O(log n)` for a point update and for a prefix sum, and a range sum is two prefixes
subtracted. The one-pass build lifts each cell one level, so it is `O(n)`, in `n + 1` cells.

## When to use

For prefix sums under point updates, where its constant factor and its single array of `n` integers
beat a segment tree on both speed and code length.

## Pitfalls

It must be indexed from one: `0 & -0` is 0, so a zero index loops forever. Ranges need an
invertible operation — they come from subtracting prefixes, and minima cannot be subtracted. And
reading `tree[i]` expecting `a[i]` is the classic mistake: only odd cells hold a single value.
