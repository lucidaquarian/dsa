# Segmented sieve

## Intuition

The plain sieve finds every prime below n, and to reach a window near n it holds an array of size n. For a hundred numbers around a million, that is ten thousand times the memory the answer needs.

The fix follows from one fact: every composite in the window has a prime factor no larger than the square root of the window's top. So only the primes below that root can cross anything out, and those come from an ordinary sieve of a far smaller array.

With them in hand the window is sieved alone. For each base prime p, find its first multiple at or above the start, then step by p. Two things need care. That first multiple is `ceil(lo / p) × p`, unless p² is larger, in which case smaller ones were handled by a smaller prime. And the array is indexed by *offset*: number m lives at m − lo. The offset is the trick — it makes the memory proportional to the window, not to its distance from zero.

What survives is prime by the same argument as before, and a range anywhere on the number line costs what one at the beginning would.

## Pseudocode

```text
procedure SEGMENTED(lo, hi)
  base ← SIEVE(⌊√hi⌋)                    // every prime that can matter
  composite ← array of hi − lo + 1 falses
  for p in base
    start ← max(p × p, ⌈lo / p⌉ × p)     // first multiple at or above lo and p²
    for m from start to hi step p
      composite[m − lo] ← true           // offset, not the number
  return every k in lo..hi with composite[k − lo] false
```

## Complexity

O((hi − lo) log log hi) time, plus O(√hi log log hi) for the base primes. Space is O(hi − lo + √hi), the window and the base list, against O(hi) for the plain sieve.

## When to use

Primes in a high range, counting primes in bands, or sieving a range too large to hold by walking it a block at a time. Blocks are usually sized to fit in cache, which beats the plain sieve even when both would fit in memory.

## Pitfalls

Forgetting the offset writes outside the array or silently marks the wrong entries. Using `floor` where `ceil` is needed crosses out a number below the window. And a window low enough to contain one of the base primes must not let that prime cross itself out.
