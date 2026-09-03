# Hash function: multiplication

## Intuition

The multiplication method multiplies the key by a constant `A` between 0 and 1, keeps only the fractional part, and scales that fraction up to the table size. The fraction lies in `[0, 1)`, so `floor(m × frac)` is a slot in `0 .. m-1`.

Multiplying by an irrational constant spreads consecutive keys around the unit interval almost evenly. Knuth's choice `A = (sqrt(5) − 1) / 2 ≈ 0.618`, the reciprocal of the golden ratio, fills the interval as uniformly as any constant can. Because only the fraction matters, `m` can be anything, including a power of two.

On the canvas, watch the fractional part become a position along the row of buckets. Consecutive keys such as 10, 11, 12 jump to distant slots, and chains stay short even for a round `m` that would break the division method.

## Pseudocode

```text
A ← (sqrt(5) − 1) / 2

function HASH-MULTIPLICATION(key, m)
  frac ← fractional part of (key × A)
  return floor(m × frac)

function BUILD(keys, m)
  table ← m empty lists
  for each key in keys
    append key to table[HASH-MULTIPLICATION(key, m)]
  return table
```

## Complexity

- One multiply, one fractional-part step and one floor per key, so hashing is `O(1)` in every case.
- Building the table costs `n` constant-time hashes plus `n` appends.
- Space is `O(m)` for the bucket array, with stored keys adding `O(n)`.
- The bound covers computing the slot, not the length of the chain waiting there.

## When to use

- Integer keys when `m` is a power of two, where division degrades.
- Inputs with runs of consecutive or evenly spaced keys.
- Prefer division when a single modulo is cheaper and `m` is prime.
- Prefer a string hash when keys are text.

## Pitfalls

- Large keys times `A` lose floating-point precision; the fraction becomes noisy beyond about 2^53.
- A simple fraction such as `A = 0.5` collapses many keys onto few slots.
- Small `m` still yields long chains; spreading keys cannot create room.
- Floating-point rounding can differ across platforms, so results may not be portable.
