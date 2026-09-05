# Prime factorisation

## Intuition

Every whole number above 1 is a product of primes, in exactly one way apart from their order. Finding them needs no primality test at all — just division, in the right order.

Start at 2 and divide it out as often as it goes, then 3, then 4, then 5. By the time 4 is tried every factor of 2 has gone, so it can never divide; nor can 6, or 9, or any composite. Each divisor that *does* go is therefore prime, and the algorithm never asks whether it is.

The stopping rule makes it fast enough to use. If nothing up to √n divides n then n is prime, since a composite has two factors whose product is n and both cannot exceed its root. Once the divisor passes the root of what is left, the remainder goes into the answer as it stands.

"What is left" matters: the bound falls as factors come out, so 2·2·2·1009 checks divisors only to about 32, not to 8072.

Beyond a few digits this becomes hopeless, and that is not a defect of the method but the assumption a great deal of cryptography rests on.

## Pseudocode

```text
procedure FACTORISE(n)
  out ← empty
  d ← 2
  while d × d ≤ n
    while n mod d = 0
      append d to out                    // d is prime: everything smaller is gone
      n ← n / d
    d ← d + 1
  if n > 1
    append n to out                      // the leftover is prime
  return out
```

## Complexity

O(√n) divisions in the worst case, which is when n is prime or has one large prime factor. Numbers that are mostly small factors finish far sooner, since the bound falls each time something is divided out. O(log n) space for the factors themselves.

## When to use

Small numbers, and questions needing the factors themselves rather than a yes or no: totients, divisor counts, simplifying ratios. Beyond about eighteen digits, Pollard's rho and the quadratic sieve are the tools.

## Pitfalls

Testing `d ≤ √n` against the *original* n rather than the current remainder does far more work than necessary. Forgetting the leftover drops the largest factor entirely, giving a product that is too small. And recomputing the square root inside the loop is slower than comparing d × d, which needs no floating point at all.
