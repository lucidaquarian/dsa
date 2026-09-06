# Fast Fourier transform (butterfly diagram)

## Intuition

The transform of a sequence of n values is n sums, each over all n terms: n² multiplications. The
fast transform gets it to n log n by noticing that the sum splits.

Separate the even-indexed terms from the odd. Each half is a transform of size n/2, and the two
halves recombine into the whole with one multiplication per output pair — the even part plus a
twiddle factor times the odd part, and the same two with a minus sign. That pair of outputs from a
pair of inputs is the butterfly, and it is where the whole saving lives: two results for one
multiplication. Recurse, and the work is T(n) = 2T(n/2) + n/2, which is n log n.

Done bottom-up, the recursion becomes log n stages of n/2 butterflies. The one preparation needed
is to permute the input by bit-reversal, which puts every value where the interleaving of evens and
odds would have left it, so each stage joins cells that are next to each other.

This page works modulo 17 rather than with complex numbers: the same algorithm, with the eighth
root of unity taken from a finite field instead of the unit circle, so every number on screen is
exact rather than a rounded 0.7071.

## Pseudocode

```
bit-reverse the input
for len = 2, 4, 8, ... n:
  step = w^(n/len)
  for each block of len:
    t = 1
    for j in the first half of the block:
      u = a[top]; v = a[bottom] * t
      a[top] = u + v; a[bottom] = u - v
      t = t * step
```

## Complexity

log n stages of n/2 butterflies, one multiplication each: (n log n)/2 multiplications and n log n
additions, against the n² of the definition. At n = 8 that is 12 against 64. Space is the array
itself, since every stage overwrites in place.

## When to use

Convolution, which is what it is really for: multiplying two polynomials or two long integers is
three transforms and n pointwise products, so n log n instead of n².

## Pitfalls

Forgetting the bit-reversal, which silently transforms a permutation of the input. Using a root
whose order is not exactly n — then the transform is not invertible. And the modular version needs
n to divide p − 1, which is why the primes used for it are chosen rather than convenient.
