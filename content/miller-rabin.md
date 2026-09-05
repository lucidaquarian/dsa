# Miller-Rabin witnesses

## Intuition

Fermat's little theorem says a^(p−1) ≡ 1 for any base a not divisible by a prime p, which gives a test: if the power is not 1, the number is composite. The trouble is what passes anyway — Carmichael numbers like 561 satisfy Fermat for every base coprime to them.

Miller-Rabin adds a second fact: modulo a prime, the only square roots of 1 are 1 and −1. Write n − 1 as d · 2^s with d odd and look at a^d, a^2d, … a^(n−1). If n is prime that sequence ends at 1 and the step before the first 1 was n − 1, so either a^d is already 1 or n − 1 appears among the squarings.

If neither happens, the sequence reached 1 through a square root a prime forbids: n is composite, proved rather than guessed, and the base is a *witness*.

The direction of the certainty matters. A witness proves composite; no witness proves nothing alone and means "probably prime", each further base cutting a composite's survival chance to at most a quarter. Below three million the bases 2, 3, 5 and 7 are exhaustive, which makes this page exact — a fact about small numbers, not the test.

## Pseudocode

```text
procedure MILLER-RABIN(n, bases)
  write n − 1 as d · 2^s with d odd
  for a in bases
    x ← a^d mod n
    if x = 1 or x = n − 1
      continue                           // says nothing against n
    for r from 1 to s − 1
      x ← x² mod n
      if x = n − 1 then break            // an allowed square root of 1
    if x ≠ n − 1
      return "composite"                 // a is a witness
  return "probably prime"
```

## Complexity

O(k log n) multiplications for k bases — one fast exponentiation and at most s squarings each — in O(1) space. Against trial division's O(√n) that is the difference between a length and a number.

## When to use

Any number too large for trial division, above about twelve digits: key generation, prime hunting, and as the filter before a slower proof. Deterministic base sets exist for 64-bit numbers.

## Pitfalls

Reading "no witness found" as "prime" overstates it unless the base set is proven exhaustive for the range. Bases must be reduced modulo n, and n odd and above 3. And the squaring loop runs s − 1 times, not s: the last would reach a^(n−1), which Fermat already covers.
