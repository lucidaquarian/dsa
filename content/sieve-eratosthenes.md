# Sieve of Eratosthenes

## Intuition

To find every prime up to n, do not ask which numbers are prime. Ask which are not, and let the composites announce themselves.

Write out 2 to n. The first is prime, so cross out its multiples. Move to the next still standing — it survived because nothing below divides it — and cross out its multiples. Repeat. What remains has no divisor at all, and nothing was ever divided: only addition was used.

Two details make it fast. Crossing out for p can start at p², since any smaller multiple of p has a factor below p and went already. And the outer loop stops once p² passes n, because every composite has a prime factor no larger than its own root.

The cost is the surprise. Each composite is crossed once per distinct prime factor, and the sum of n/p over primes up to n grows like n log log n — barely more than n. Testing each number separately would be O(n√n).

The price is memory: the whole range is held at once. That is what the segmented version addresses, and it is the only real limitation of an otherwise unbeatable method.

## Pseudocode

```text
procedure SIEVE(n)
  composite ← array of n + 1 falses
  for p from 2 while p × p ≤ n
    if composite[p]
      continue                           // already crossed out, so not prime
    for m from p × p to n step p
      composite[m] ← true                // smaller multiples were reached already
  return every k in 2..n with composite[k] false
```

## Complexity

O(n log log n) time — near enough linear that the difference rarely matters — and O(n) space, one bit per number if packed. The square-root cut-off and the p² start both change the work and not the answer.

## When to use

Whenever every prime below a bound is wanted: factor tables, totients, divisor counts, and the base-prime step of the segmented sieve. For one number's primality it is the wrong tool.

## Pitfalls

Starting the inner loop at 2p instead of p² still gives the right answer while doing considerably more work, so a test that only checks the primes will not notice. Marking 0 and 1 as prime by forgetting to skip them is the other classic. And the memory is linear in the *bound*, not in the count of primes, which is what makes a range far from zero expensive.
