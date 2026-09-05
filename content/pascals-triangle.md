# Pascal's triangle

## Intuition

Ask how many ways there are to choose k things from n, and one observation answers it without any arithmetic beyond addition.

Single out one item. Every choice either takes it or leaves it: taking it leaves k − 1 to choose from the other n − 1, leaving it leaves k. The cases cannot overlap and nothing else is possible, so the count is their sum.

Row by row, that rule is Pascal's triangle: each entry the sum of the two above, with 1 down both edges because there is one way to take nothing and one to take everything. Row n holds every binomial coefficient for n in order.

Building it is worth it when many coefficients are wanted, or when they must stay exact. The formula n! / (k!(n−k)!) computes each alone, but its factorials overflow long before the answer does — 21! already exceeds what a double holds exactly, while the triangle reaches that row adding numbers no larger than the answer.

A row read sideways adds to 2ⁿ, since every subset of n things is counted once in it. And if order matters, multiplying by k! turns each coefficient into a count of ordered selections.

## Pseudocode

```text
procedure PASCAL(rows)
  tri ← [[1]]
  for n from 1 to rows − 1
    row ← [1]                            // one way to choose nothing
    for k from 1 to n − 1
      append tri[n−1][k−1] + tri[n−1][k] // take the new item, or leave it
    append 1                             // one way to take everything
    append row to tri
  return tri                             // tri[n][k] is n choose k
```

## Complexity

O(n²) time and space for the whole triangle, which is one addition per entry. A single coefficient costs O(k) by the multiplicative formula and no space at all, so the triangle earns its keep only when several are wanted — or under a modulus, where it is often the simplest exact route.

## When to use

Combinatorics over small n, dynamic programming that counts paths or subsets, and computing coefficients modulo a prime. For one coefficient with large n, the multiplicative formula is better.

## Pitfalls

Reading the parents from the wrong columns gives a triangle that still looks plausible — symmetric, edges of 1 — but wrong inside, so a test must check interior entries. The numbers grow exponentially, so any depth needs big integers. And k > n must give 0 rather than falling off the row.
