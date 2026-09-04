# Array rotation (cyclic replacement)

## Intuition

The reversal method rotates in three passes, writing every value twice. Cyclic replacement does it in one pass, writing every value exactly once — the price is some arithmetic.

Rotating left by k means the value at index i + k belongs at index i. So start at index 0, pull in whatever sits k ahead, then move to that index and repeat. Each hop puts one value in its final home. Keep hopping and you eventually land back where you started.

The catch is that the hops from index 0 need not visit everything. Following +k around a ring of n positions traces a cycle whose length is n / gcd(n, k), so there are gcd(n, k) separate cycles in all. Rotate twelve values by four and you get four cycles of three; rotate by five and gcd is one, so a single cycle covers the lot. That is why the outer loop runs gcd(n, k) times rather than once.

One value per cycle has to be put aside before the hopping starts, because the position it would be read from is the one about to be overwritten last.

## Pseudocode

```text
procedure ROTATE-LEFT(a, by)
  n ← length(a); k ← by mod n
  for start ← 0 to gcd(n, k) − 1
    held ← a[start]; at ← start
    loop
      from ← (at + k) mod n
      if from = start then break        // the cycle has closed
      a[at] ← a[from]; at ← from
    a[at] ← held                        // close it with the saved value
  return a
```

## Complexity

Every index is written exactly once across all cycles, so O(n) time with n writes — half what the reversal method costs. O(1) space. Computing gcd is O(log n) and vanishes into the noise.

## When to use

When writes are the expensive part: rotating a large buffer, or values that are costly to move. Otherwise the reversal method is usually preferred for being far easier to get right.

## Pitfalls

Missing the cycle count and looping only from index 0 leaves most of the array untouched whenever gcd(n, k) > 1. Overwriting the start before the cycle closes loses a value. As always, `k mod n` first.
