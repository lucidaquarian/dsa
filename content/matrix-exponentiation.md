# Matrix exponentiation

## Intuition

Computing F(n) by adding is n steps. That is fine until n is a billion, and then it is not.

A linear recurrence can be written as a matrix. For Fibonacci, [[1,1],[1,0]] takes the pair (F(k+1), F(k)) to the next pair — one step. Applying it n times means raising it to the n-th power, and a power need not be reached one multiplication at a time: squaring doubles how far a single application carries.

So the binary trick that computes a^n in log n multiplications computes the matrix in log n products, each a fixed nine multiplications for a 2×2, and F(n) is then one lookup. A billion steps become about thirty products.

None of this is special to Fibonacci. Any recurrence whose terms are a fixed linear combination of the previous k has a k×k matrix and the same halving, at k³ log n. Counting walks of length n in a graph is the same computation with the adjacency matrix.

What it does not survive is non-linearity. A recurrence with a product of earlier terms, or a condition in it, has no matrix, and the halving has nothing to hold on to.

## Pseudocode

```text
procedure FIB(n)
  result ← identity
  m ← [[1, 1], [1, 0]]                   // one Fibonacci step
  while n > 0
    if n is odd
      result ← result × m
    m ← m × m                            // doubles the steps m stands for
    n ← ⌊n / 2⌋
  return result[0][1]                    // F(n)
```

## Complexity

O(log n) matrix products, each O(k³) for a k×k matrix, so O(k³ log n) overall — O(log n) for Fibonacci. O(k²) space. Against O(n) additions the win only appears for large n; below a few hundred, adding is faster and simpler.

## When to use

Enormous indices of a linear recurrence, counting walks of a given length in a graph, and recurrences under a modulus, where the entries stay small and the exactness is free.

## Pitfalls

Matrix multiplication does not commute, so the order of `result × m` matters — harmless for powers of one matrix, which makes it easy to leave wrong. Fibonacci overflows a 64-bit integer by n = 93, so large n needs a modulus or big integers. And which entry to read depends on the convention; the wrong one is off by a term.
