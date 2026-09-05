# Strassen matrix multiplication

## Intuition

Multiplying two n×n matrices by the definition costs n³ scalar multiplications: one for each pair of a row entry and a column entry. Splitting each matrix into four quarters does not help by itself — the product of two 2×2 block matrices is eight block products, and eight problems of half the width cost exactly what one problem of full width costs.

Strassen found a way to get the four answer blocks from seven products instead of eight. Writing A as a b over c d and B as e f over g h, the seven are combinations, not single entries:

M1 = (a+d)(e+h), M2 = (c+d)e, M3 = a(f−h), M4 = d(g−e), M5 = (a+b)h, M6 = (c−a)(e+f), M7 = (b−d)(g+h).

Then C = M1+M4−M5+M7, M3+M5 over M2+M4, M1−M2+M3+M6. Every product not wanted in a given entry cancels, by design.

Nothing here is commutative trickery, so a, b, ... h may be blocks rather than numbers. Recursing gives seven half-width matrix multiplications rather than eight, and that single missing product is what breaks the cubic barrier.

## Pseudocode

```text
procedure STRASSEN(A, B)                  // a b / c d  and  e f / g h
  if the matrices are 1×1 then return their product
  m1 ← STRASSEN(a + d, e + h)
  m2 ← STRASSEN(c + d, e)
  m3 ← STRASSEN(a, f − h)
  m4 ← STRASSEN(d, g − e)
  m5 ← STRASSEN(a + b, h)
  m6 ← STRASSEN(c − a, e + f)
  m7 ← STRASSEN(b − d, g + h)
  return [ m1 + m4 − m5 + m7 ,  m3 + m5 ;
           m2 + m4           ,  m1 − m2 + m3 + m6 ]
```

## Complexity

Seven sub-problems of half the width, with the additions costing Θ(n²): T(n) = 7T(n/2) + Θ(n²). Level k holds 7ᵏ sub-problems of width n/2ᵏ, so the work per level grows by 7/4 and the leaves dominate: T(n) = Θ(n^log₂7) = Θ(n^2.807). Space is Θ(n²), since each level allocates its own sums.

## When to use

Large dense matrices, where the exponent has room to tell. Libraries switch to it above a few hundred rows: eighteen additions against four is a real cost on small blocks.

## Pitfalls

Odd dimensions need padding or careful splitting. The intermediate sums grow, so numerical stability is worse than the ordinary method's. And a naive implementation loses to a well-tuned cubic one at any size you are likely to meet.
