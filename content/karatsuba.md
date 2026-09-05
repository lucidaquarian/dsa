# Karatsuba multiplication

## Intuition

Long multiplication of two n-digit numbers writes down a digit product for every pair of digits: n² of them.

Split each number in half. With x = a·10^m + b and y = c·10^m + d, the product is ac·10²ᵐ + (ad + bc)·10^m + bd. Four products of half-width numbers — and four half-size problems cost exactly what one full-size problem costs, so splitting on its own buys nothing.

Karatsuba's observation is that the middle term can be had for one product rather than two. Expand (a − b)(c − d) = ac − ad − bc + bd, and rearrange: ad + bc = ac + bd − (a − b)(c − d). The two outer products are already needed, so one more yields the middle. Three half-size multiplications, plus additions, which are cheap.

Apply that at every level and the number of digit products falls from 4ᵏ to 3ᵏ. Two-digit factors take three single-digit products instead of four.

The more familiar form of the trick uses (a + b)(c + d). The subtractive form is used here because a difference of two half-width numbers is still half-width, so no carry digit has to be explained away.

## Pseudocode

```text
procedure KARATSUBA(x, y, size)
  if size = 1 then return x × y
  m ← size / 2 ;  p ← 10^m
  a ← ⌊x / p⌋ ;  b ← x mod p
  c ← ⌊y / p⌋ ;  d ← y mod p
  hi  ← KARATSUBA(a, c, m)
  lo  ← KARATSUBA(b, d, m)
  dif ← KARATSUBA(|a − b|, |c − d|, m) × sign(a − b) × sign(c − d)
  mid ← hi + lo − dif                     // this is a·d + b·c
  return hi·p² + mid·p + lo
```

## Complexity

Three sub-problems of half the width, with linear splitting and adding: T(n) = 3T(n/2) + Θ(n). The recursion tree has log₂ n levels and 3ᵏ nodes at level k, so the leaves dominate and T(n) = Θ(n^log₂3) = Θ(n^1.585). Space is Θ(n) for the digits, on a stack log₂ n deep.

## When to use

Big-integer libraries, once the numbers are long enough — a few hundred bits — that the extra additions and bookkeeping are repaid. Below that, schoolbook multiplication wins. Above it, Toom-Cook and FFT-based methods win in turn.

## Pitfalls

Recursing down to single digits throws away the machine's own multiplier; real implementations stop at a word. The middle term is a subtraction, so signs matter.
