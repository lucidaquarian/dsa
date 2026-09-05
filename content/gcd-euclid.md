# Euclid, extended

## Intuition

Anything dividing both a and b also divides what is left when b is taken out of a as often as it goes. That one observation is the algorithm: the pair (a, b) becomes (b, a mod b) without changing the common divisors, and the numbers shrink fast. When the remainder reaches zero, the other number is the greatest common divisor.

The shrinking is quick for a reason worth knowing: the larger number at least halves every *two* rounds, so the count of divisions follows the digits, not the values. The slowest inputs are consecutive Fibonacci numbers, where every quotient is 1.

The extended version adds one thing: whole numbers x and y with a·x + b·y = gcd. Those exist for any pair — Bézout's identity — and are not obvious from the gcd. Reading the divisions backwards produces them: at the bottom the gcd is 1 × gcd + 0 × 0, and undoing one division at a time turns that into a combination of the original two numbers.

The lowest common multiple then costs nothing: a × b counts every prime factor of both, and dividing by the gcd removes the shared ones exactly once.

## Pseudocode

```text
procedure EXTENDED-GCD(a, b)
  rows ← empty                             // remember each (a, b, a ÷ b)
  while b ≠ 0
    append (a, b, ⌊a / b⌋) to rows
    (a, b) ← (b, a mod b)
  x, y ← 1, 0                              // gcd = 1·gcd + 0·0
  for (·, ·, q) in reversed rows
    x, y ← y, x − q·y                      // undo one division
  return a, x, y                           // a is the gcd, and ax + by = a
```

## Complexity

O(log min(a, b)) divisions, proportional to the digits. The plain version needs O(1) space; keeping the quotients to run backwards costs O(log min(a, b)), which a forward version of the recurrence avoids.

## When to use

Reducing fractions, and everywhere the extended coefficients matter: modular inverses when the modulus is not prime, solving ax ≡ b (mod m), the Chinese remainder theorem, and RSA key generation.

## Pitfalls

The coefficients can be wrong while the gcd is right, so testing the divisor alone tests half the algorithm. Signs are easy to lose: one of x and y is usually negative, and that is not a bug. With a or b zero the answer is the other number. And a·b for the lowest common multiple can overflow where dividing by the gcd first would not.
