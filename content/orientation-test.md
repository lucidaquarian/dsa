# Orientation of three points

## Intuition

Walk from *a* to *b*, then on to *c*. Did you bend left, bend right, or carry straight on? That single question is the foundation of the whole of computational geometry, and it is answered by one number.

Take the step *a* → *b* and the step *a* → *c* as vectors. Their cross product — in two dimensions, a single scalar — is twice the signed area of the triangle *abc*. Sign is all that matters: positive means *c* lies to the left of the ray *a* → *b*, negative means it lies to the right, zero means all three sit on one line. Swap the last two arguments and the sign flips, because you have walked the triangle the other way round.

Nothing here needs an angle. No arctangent, no division, no square root: three subtractions, two multiplications, one subtraction. On integer coordinates every step stays an integer, so "the sign of the cross product" is a decision that cannot be spoiled by rounding.

## Pseudocode

```text
orientation(a, b, c)
  cp ← (b.x − a.x)·(c.y − a.y) − (b.y − a.y)·(c.x − a.x)
  if cp > 0 return LEFT
  if cp < 0 return RIGHT
  return COLLINEAR
```

## Complexity

Five arithmetic operations and two comparisons, none of them depending on the input's size: constant time, constant space. Every algorithm that follows is priced in calls to this one, so a hull that makes O(*n* log *n*) orientation tests really does cost O(*n* log *n*) time.

## When to use

Whenever a geometric question reduces to "which side?". Convex hulls, segment intersection, polygon containment, triangulation and point location are all built from it.

## Pitfalls

Doing it with floating point. A cross product near zero on inexact coordinates gives an answer that is neither reliably zero nor reliably signed, and two different tests can then disagree about the same three points — which crashes hull code that assumes consistency. Keep the coordinates integral where you can. And remember the cross product overflows: coordinates near 2³¹ need wider arithmetic.
