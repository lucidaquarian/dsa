# Fast exponentiation

## Intuition

Raising a number to the power e by multiplying e times is the obvious method and far slower than necessary. Write e in binary and a shorter route appears.

Any exponent is a sum of distinct powers of two — that is what its binary form says. So a^45, with 45 as 101101, is a^32 × a^8 × a^4 × a: four factors rather than forty-five. And they are cheap, each being the square of the one before, so squaring repeatedly from a passes every power the exponent needs.

The loop does both jobs at once. At each step it looks at the lowest bit of the exponent: if set, the current square is one of the needed factors and gets multiplied into the running answer; either way the square is squared again and the exponent halved. The number of steps is the number of binary digits — about log₂ e — so an exponent in the millions costs about twenty multiplications.

Doing it modulo something keeps every intermediate small: reducing after each multiplication never changes the answer, and stops the numbers from growing beyond a machine word. That is what makes this practical for cryptography, where the exponents have hundreds of digits and the naive method has no meaning at all.

The same halving works for anything associative — matrices most usefully, which is how a linear recurrence advances n terms in log n steps.

## Pseudocode

```text
procedure POWER(base, exp, mod)
  result ← 1
  b ← base mod mod
  while exp > 0
    if exp is odd
      result ← (result × b) mod mod    // this bit of the exponent is set
    b ← (b × b) mod mod                // the next bit is worth b squared
    exp ← ⌊exp / 2⌋
  return result
```

## Complexity

O(log e) multiplications: one squaring per binary digit, plus one more for each digit that is set. O(1) space. Against O(e) for the naive loop, the saving is the difference between a number and its length.

## When to use

Modular arithmetic at cryptographic sizes, Fermat-style primality tests, computing modular inverses, and — with matrices in place of numbers — jumping n steps along a linear recurrence in logarithmic time.

## Pitfalls

Squaring before multiplying in, rather than after, uses the wrong power and gives a wrong answer that still looks plausible. Without the modulus the intermediates overflow silently. And an exponent of zero must give 1, which the loop handles only because it never runs.
