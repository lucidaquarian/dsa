# Hash function: division

## Intuition

A hash function turns a key into a slot index in a table of `m` buckets. The division method is the simplest way: take the key modulo `m`. Every integer lands in `0 .. m-1` after a single remainder operation.

It works because the remainder depends on all of the key's bits when `m` is a prime not close to a power of two, so nearby keys scatter. A power-of-two `m` simply masks off the high bits and ignores them.

On the canvas, watch each key travel to bucket `key % m` and join the chain there. Keys sharing a remainder pile up together; an input whose stride shares a factor with `m` makes the chains visibly lopsided.

## Pseudocode

```text
function HASH-DIVISION(key, m)
  return key mod m

function BUILD(keys, m)
  table ← m empty lists
  for each key in keys
    append key to table[HASH-DIVISION(key, m)]
  return table
```

## Complexity

- One modulo per key, so best, average and worst are all `O(1)` regardless of input.
- Building the table is `n` hashes plus `n` appends, linear in the number of keys.
- Space is `O(m)` for the bucket array; the chains add `O(n)` for the stored keys.
- The bound says nothing about chain length; distribution quality is where the choice of `m` matters.

## When to use

- Integer keys with a prime table size and no input pattern related to `m`.
- A cheap default for chaining tables.
- Prefer the multiplication method when `m` must be a power of two.
- Prefer a polynomial hash for string keys.

## Pitfalls

- A power-of-two `m` keeps only the low bits, so keys differing in high bits collide.
- Negative keys give a negative remainder in JavaScript; the demo assumes non-negative keys.
- Keys in arithmetic progression with a stride dividing `m` fill only a few buckets.
- A constant function is also `O(1)`; speed says nothing about quality.
