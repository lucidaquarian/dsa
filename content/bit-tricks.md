# Bit tricks: power of two, single number, swap

## Intuition

Three one-line tricks, each obvious once you see the shape of the numbers involved.

**Power of two.** A power of two is a single 1 sitting in one column, because that is what a place value is. So instead of counting the 1s, clear the lowest one with `n & (n - 1)` and see whether anything is left. If the number had a single 1, subtracting 1 turns every column below it on and that column off, the two share nothing, and the AND is zero. If it had more, every 1 above the lowest survives. The `n > 0` guard matters: zero also gives zero, and is not a power of two.

**Single number.** Given a list where every value appears twice except one, XOR the whole list together. XOR flips a column once for each 1 above it, so a value seen twice flips its columns back and contributes nothing. The pairs cancel wherever they sit, so no sorting and no set is needed — one running number of memory, one pass, and order is irrelevant.

**Swap without a temporary.** `a ^= b` replaces a with a record of how the two differ. Then `b ^= a` cancels the b out of that record and leaves the original a; `a ^= b` cancels the a and leaves the original b. It is a curiosity rather than an optimisation — a compiler does better with a temporary — but it is a clean demonstration that XOR is its own inverse.

## Pseudocode

```text
IS-POWER-OF-TWO(n) → n > 0 and (n and (n − 1)) = 0

SINGLE-NUMBER(xs)
  acc ← 0
  for x in xs: acc ← acc xor x     // pairs cancel, wherever they sit
  return acc

SWAP(a, b): a ← a xor b; b ← b xor a; a ← a xor b
```

## Complexity

O(1) for the power test and the swap; O(n) time and O(1) space for the single number.

## When to use

Capacity checks in hash tables and allocators, finding an unpaired item in one pass, and interview questions.

## Pitfalls

The XOR swap silently zeroes both values when the two names refer to the same storage — `swap(x, x)` destroys x. The single-number trick needs *exactly* one value appearing an odd number of times; with two, the XOR returns their combination, and separating them takes a second pass that splits the list by a column where they differ.
