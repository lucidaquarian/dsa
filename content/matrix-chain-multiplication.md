# Matrix chain multiplication

## Intuition

Matrix multiplication is associative: (*AB*)*C* and *A*(*BC*) give the same matrix. It is not equally cheap. Multiplying *p*×*q* by *q*×*r* costs *pqr* scalar multiplications, and the intermediate shapes depend on where the brackets go. For 10×30, 30×5, 5×60 the two orders cost 4500 and 27000 — same answer, six times the arithmetic.

The number of bracketings is Catalan in *n*, so trying them all is hopeless. But notice what a bracketing *is*: some outermost split, everything left of it multiplied into one matrix and everything right into another. Whatever those halves cost, they cost it regardless of what happens outside them. That is the subproblem.

Let dp[*i*][*j*] be the cheapest way to multiply *Mᵢ* through *Mⱼ*. Try every split *k*: the cost is dp[*i*][*k*] plus dp[*k*+1][*j*] plus the one multiplication joining the two results, whose shape is fixed by *i*, *k* and *j* alone.

The order the table is filled in is the part worth watching. **Not row by row — by increasing span.** A span can only be priced once both halves either side of every possible split already are, and every such half is shorter. So the diagonal goes first (a single matrix costs nothing), then every pair, then every triple. The answer sits in the top-right corner, as far from the diagonal as the table goes.

This is what *interval DP* means: the state is a range and the recurrence splits it. Optimal binary search trees and palindrome partitioning are the same table with a different join.

## Pseudocode

```text
for len ← 2 to n
  for i ← 0 to n − len
    j ← i + len − 1
    dp[i][j] ← min over k in [i, j) of
        dp[i][k] + dp[k+1][j] + d[i]·d[k+1]·d[j+1]
```

## Complexity

O(*n*³) time — *n*² spans, each trying up to *n* splits — and O(*n*²) space for the table. Against Catalan-many bracketings, which is roughly 4ⁿ.

## When to use

When the cost of combining depends on the shapes of what you combine, and the combining is associative. That is rarer than it sounds, and it is the whole condition.

## Pitfalls

Off-by-one in the dimension array: *n* matrices need *n* + 1 numbers. Filling the table row by row instead of by span, which reads cells that are not written yet. And optimising this at all when the matrices are small — the bookkeeping outweighs the saving.
