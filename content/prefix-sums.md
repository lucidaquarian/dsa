# Prefix sums: range totals in one step

## Intuition

Asked for the total of indices 3 to 7, you add five numbers. Asked again for 1 to 9, you add nine more. A page full of such questions costs a pass each, and most of that work is repeated.

Do the adding once instead. Build a table where entry *i* holds the total of everything before index *i*, so the table starts at zero and ends at the grand total. It takes one pass and one addition per value.

Now any range is a subtraction. The total of indices `from` to `to` is everything up to `to` minus everything before `from` — the shared front half cancels, leaving exactly the stretch in between. One subtraction, whatever the range.

The off-by-one worth internalising is why the table is one entry longer than the array. Entry *i* means "before index *i*", so entry 0 is the empty total and the answer is `p[to + 1] − p[from]`. Defining it as "up to and including *i*" seems tidier and then a range starting at 0 has nothing to subtract.

The same idea generalises: two dimensions with inclusion-exclusion, products instead of sums, or any operation with an inverse. Without an inverse — minimum, say — subtraction has nothing to cancel, and you need a sparse table or a segment tree instead.

## Pseudocode

```text
procedure BUILD(a)
  p[0] ← 0
  for i ← 0 to length(a) − 1
    p[i + 1] ← p[i] + a[i]                  // one pass, one addition each
  return p

procedure SUM(p, from, to)
  return p[to + 1] − p[from]                // any range, one subtraction
```

## Complexity

Building costs O(n) time and O(n) extra space, once. Every query after that is O(1). It pays for itself from the second question onwards, and the array must not change — an update means rebuilding from that index on.

## When to use

Many range totals over fixed data: running balances, cumulative distributions, image integral tables, and as a subroutine wherever "sum of a window" appears. It is also the second half of the difference array, on the next page.

## Pitfalls

Mixing up the two indexing conventions is the classic bug, and it fails silently at one end. Overflow is real for long arrays of large values. And a single update invalidates the table, so this is for data you read far more than you write.
