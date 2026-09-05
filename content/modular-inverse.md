# Modular inverse

## Intuition

In arithmetic modulo m there is no division, but there is often something just as good: for a given a, a number x with a·x ≡ 1. Multiplying by x then does what dividing by a would.

Such an x exists exactly when a and m share no factor. If they share one, every multiple of a is stuck in the multiples of that factor and can never land on 1.

When m is prime the inverse has a closed form. Fermat's little theorem says a^(m−1) ≡ 1 for any a not divisible by m, so a·a^(m−2) ≡ 1 — the inverse is simply a^(m−2). That is one fast exponentiation, about log m multiplications, and needs no extra machinery at all.

When m is not prime, Fermat does not apply and extended Euclid does the job instead: it produces x and y with a·x + m·y = gcd(a, m), and if that gcd is 1, reading the equation modulo m leaves a·x ≡ 1. Same answer, no primality required, and it also reports failure honestly when the gcd is not 1.

Both routes cost O(log m). The choice between them is about the modulus, not about speed — and if many inverses are needed under one prime modulus, they can all be found in a single pass with one inversion and a running product.

## Pseudocode

```text
procedure INVERSE-PRIME(a, p)
  return POWER(a, p − 2, p)              // Fermat: a^(p−1) ≡ 1

procedure INVERSE-ANY(a, m)
  g, x, y ← EXTENDED-GCD(a, m)           // a·x + m·y = g
  if g ≠ 1
    return "none"                        // a and m share a factor
  return x mod m
```

## Complexity

O(log p) multiplications by way of Fermat, and O(log m) divisions by way of extended Euclid. O(1) space either way. Trying every residue is O(m), which is fine for a small modulus and hopeless for a cryptographic one.

## When to use

Dividing in modular arithmetic: rational arithmetic under a prime modulus, binomial coefficients modulo a prime, RSA decryption exponents, and hashing schemes that need to undo a multiplication.

## Pitfalls

Fermat's route silently returns nonsense for a composite modulus — it computes something, and that something is not an inverse. The result of extended Euclid may be negative and needs bringing back into range. And zero has no inverse under any modulus, which is worth handling rather than dividing by.
