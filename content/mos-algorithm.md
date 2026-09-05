# Mo's algorithm

## Intuition

Some range questions have no prefix trick. "How many distinct values are in
`a[l..r]`?" cannot be answered by subtracting two prefixes, because distinctness is
not additive. What you can do cheaply is *move*: given the answer for a window,
widening or narrowing it by one index costs one update to a frequency table.

So keep one window and walk it from each query to the next. In the order the queries
were asked that walk is wasteful — the window lurches across the array every time.
But the queries can be answered in any order, as long as each answer is filed back
where it was asked. So sort them: by which block of width `√n` the left end falls in,
and within a block by the right end.

That ordering tames both pointers. Inside one block the right end only ever moves
forward, so it crosses the array once per block rather than once per query. The left
end stays inside a single block, so it wanders less than `√n` per query. The price is
that every question has to be known in advance — Mo's is an offline algorithm.

## Pseudocode

```
sort queries by (from / b, to)          # b = ceil(sqrt(n))
l = 0; r = -1
for q in sorted order:
  while r < q.to:    r += 1; add(a[r])
  while l > q.from:  l -= 1; add(a[l])
  while r > q.to:    remove(a[r]); r -= 1
  while l < q.from:  remove(a[l]); l += 1
  answer[q.index] = current            # filed where it was asked
```

## Complexity

The right pointer sweeps forward at most `n` places per block and there are `√n`
blocks, giving `n√n` moves. The left pointer moves under `b = √n` per query, giving
`q√n`. Every move is one constant-time update, so the total is `O((n + q)√n)` against
the `O(qn)` a scan per query would cost.

## When to use

Offline batches of range queries whose answer updates cheaply under adding or
removing one element: distinct counts, mode, frequency-of-frequency sums.

## Pitfalls

Widen before you narrow, or the window inverts and `remove` is called on values that
were never added. Store answers under the query's original index — the reordering is
a route, not a result.
