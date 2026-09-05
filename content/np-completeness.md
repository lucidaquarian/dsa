# P, NP, and what a reduction buys

## Intuition

**P** is the problems you can solve in polynomial time. **NP** is the problems whose *answers* you can check in polynomial time: hand me an assignment, a tour, a subset, and I can verify it quickly even if finding it would have taken forever. Every problem here is in NP; whether any is in P is the open question.

What is known is how they tie together, and the tie is the **reduction**. If a polynomial-time map turns every instance of A into one of B with the same answer, a fast solver for B gives a fast solver for A. Write it A ≤p B.

Cook and Levin proved the first one from scratch. A polynomial-time checker is a circuit, and a circuit is a formula, so *every* problem in NP reduces to satisfiability. That is what **NP-complete** means: in NP, and at least as hard as all of it.

After that nobody starts from scratch again: one reduction from a known NP-complete problem is enough. Karp's list did it eight times over — 3-SAT to clique by making each clause a triangle, clique to independent set by taking the complement, Hamiltonian cycle to the travelling salesman by pricing missing roads higher. Each arrow is one such argument.

The two at the bottom have no arrow into them, and that absence is the point. Two literals per clause instead of three, two colours instead of three: both are in P. The line between easy and hard is not where intuition puts it.

The nine marked problems stand or fall together: a polynomial algorithm for any one would give one for all, and prove P = NP.

## Pseudocode

```text
A ≤p B   ⟺  ∃ f in poly time with A(x) = B(f(x)) for all x
B is NP-complete  ⟺  B ∈ NP and A ≤p B for some NP-complete A
```

## Complexity

Walking the reduction map is O(V + E) over the problems and arrows drawn. The reductions are polynomial by definition; that is the only requirement on them.

## When to use

When a problem resists you, try reducing a known NP-complete one *to* it. Success means giving up on an exact fast algorithm and reaching for approximation, a solver, or a special case.

## Pitfalls

Reducing in the wrong direction proves nothing. Skipping the proof that the problem is in NP gives only NP-hardness. And "NP-hard" said of a problem that is merely slow.
