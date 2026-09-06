# Sqrt decomposition

## Intuition

A range sum read straight off the array costs one addition per value. A segment tree
gets that down to `log n`, but needs a tree. Between them sits something blunter: cut
the array into blocks of a fixed width and remember one number per block.

A query then has three parts: a ragged start read value by value, whole blocks in the
middle taken one addition each, and a ragged end read singly again.

The width is the only decision. Each ragged end costs less than a block; the middle
costs one addition per whole block, of which there are `n / b`. Making blocks wider
shrinks the middle and grows the ends, and narrower does the reverse, so the two are
balanced when `b` equals `n / b` — that is, at `b = ⌈√n⌉`. Nothing is built: the
blocks are brackets over the array, and a point update rewrites one value and one
block total.

## Pseudocode

```
build(a):
  b = ceil(sqrt(n))
  for i = 0 .. n-1:
    block[i / b] += a[i]

sum(l, r):
  total = 0
  while l <= r and l % b != 0: total += a[l]; l += 1
  while l + b - 1 <= r:        total += block[l / b]; l += b
  while l <= r:                total += a[l]; l += 1
  return total
```

## Complexity

Each partial end is shorter than a block, so it reads under `b = √n` values; the
middle takes at most `n / b = √n` block totals. That is `O(√n)` per query, worst case
about `2√n` when both ends are ragged. Building is one pass, `O(n)`, and the summary
is `√n` numbers.

## When to use

When the query is awkward to express as a tree merge, or when you want something you
can write correctly in five minutes. A block can hold anything — a sorted copy, a
frequency table — so it carries operations a segment tree cannot.

## Pitfalls

The whole-block loop must test `l + b - 1 <= r`, not `l + b <= r`, or it drops the
last whole block and answers correctly while doing more work. The final block is
usually short, so never assume it holds `b` values.
