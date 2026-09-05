# Catalan numbers

## Intuition

The same sequence — 1, 1, 2, 5, 14, 42, 132 — counts a surprising range of things: balanced bracket sequences of n pairs, binary trees with n nodes, triangulations of a polygon, paths that never cross a diagonal. They agree because they share one recursive shape.

Take the brackets. In any balanced sequence the first bracket closes somewhere, splitting the rest into two independent halves: what sits inside that first pair, and what follows it. If the inside holds j pairs then the outside holds n − 1 − j, and every combination of a valid inside with a valid outside is a valid whole. Summing the product over every j gives the count — a convolution, and it is the only thing the algorithm does.

The same argument tells the tree story: the first pair is the root, the inside is the left subtree and the outside is the right, so the two problems are literally the same question with different words.

There is a closed form, C(n) = (2n choose n) / (n + 1), which is far faster and explains nothing: the recurrence says *why* the count splits, the formula only what it comes to.

## Pseudocode

```text
procedure CATALAN(n)
  c[0] ← 1                               // one empty arrangement
  for i from 1 to n
    total ← 0
    for j from 0 to i − 1
      total ← total + c[j] × c[i − 1 − j]  // inside the first pair, then after it
    c[i] ← total
  return c
```

## Complexity

O(n²) time for every value up to n, and O(n) space. The closed form gives a single value in O(n) multiplications and divisions, or O(1) with precomputed factorials — but it needs exact arithmetic to be trusted, since the division is only whole at the end.

## When to use

Counting structures with a recursive split: bracket sequences, tree shapes, polygon triangulations, stack-sortable permutations, ballot problems. Recognising a Catalan count in a problem often replaces a search with a formula.

## Pitfalls

The convolution indices are easy to get wrong: the two factors must sum to i − 1, not i, because the first pair is used up. The numbers grow like 4ⁿ, so the sequence outruns double precision by about n = 30. And two things counted by the same sequence are not automatically in correspondence — the equal counts are a fact to prove, not to assume.
