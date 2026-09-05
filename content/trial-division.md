# Primality by trial division

## Intuition

Is n prime? The definition says: check whether anything between 2 and n − 1 divides it. Two observations cut that down enormously.

The first: divisors come in pairs. If d divides n so does n / d, and one of the pair is no larger than √n. So if nothing up to the root divides n, nothing above it does, and testing stops there — a thousand tests rather than a million, for a number near a million.

The second: after 2 no even number can be a divisor of an odd n, so the walk steps by two. That halves the work for one special case at the start.

What comes out is a *proof* either way: a divisor found is a factor, and none found means prime. Nothing is probabilistic and nothing depends on a choice of parameters.

The trouble is that √n grows with the number, not with its length. Adding two digits multiplies the work by ten. At twenty digits this method takes billions of operations; at a hundred digits — ordinary for cryptography — there is no machine and no amount of time that would finish. That is why probabilistic tests exist: not because certainty is unwanted, but because it is unaffordable.

## Pseudocode

```text
procedure IS-PRIME(n)
  if n < 2 return false
  if n mod 2 = 0 return n = 2            // two is the only even prime
  d ← 3
  while d × d ≤ n                        // divisors above the root have a partner below
    if n mod d = 0
      return false
    d ← d + 2                            // odd divisors only
  return true
```

## Complexity

O(√n) divisions in the worst case, which is when n is prime or has only large factors, and O(1) space. Skipping even numbers halves the constant; skipping multiples of 3 as well (stepping 2, 4, 2, 4) removes another third.

## When to use

Small numbers, and any case where certainty matters and the number is within reach — up to about twelve digits is comfortable. For larger numbers, Miller-Rabin decides in microseconds what this would never finish.

## Pitfalls

Writing `d ≤ √n` recomputes a root each iteration and invites floating-point trouble at the boundary; `d × d ≤ n` is exact and faster. Stepping by 1 doubles the work for nothing. And a composite with a small factor exits at once, so timing this on random inputs flatters it badly.
