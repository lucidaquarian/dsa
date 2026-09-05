# Bitset operations

## Intuition

A set drawn from a small, fixed universe can be one number: bit i is 1 exactly when element i is a member. Written that way, the set operations are the bitwise operations, one for one. Union is OR, because OR keeps what either side has. Intersection is AND. Difference is `a & ~b` — the inverted second set is 1 everywhere B is absent, so ANDing keeps the elements A has and B lacks. Symmetric difference is XOR, which keeps what is in exactly one of them. Membership is `(s >> x) & 1`.

The reason this matters is not elegance. A hash set doing a union walks the elements one at a time; a bitset does 64 of them in one instruction, because the machine word is already a 64-element vector. That is a factor of 64 on every operation, with no hashing and perfect cache behaviour — the set is a contiguous block of words.

The costs are the mirror image. Space is one bit per *possible* element, present or not, so a bitset over a sparse universe wastes most of what it allocates. And two operations still cost per element: counting the members, which is a popcount, and iterating them.

## Pseudocode

```text
procedure SET-OPS(a, b)              // a and b are bitsets over the same universe
  union      ← a or b                // one instruction, every element at once
  intersect  ← a and b
  difference ← a and (not b)
  symmetric  ← a xor b
  member(s, x) ← (s and (1 shifted left x)) ≠ 0
  size(s)    ← popcount(s)           // the one part still per element
```

## Complexity

O(u / w) for every combining operation, where u is the universe size and w the machine word — one pass over the words, not the elements. O(1) for membership, insertion and removal. O(u / w) space, independent of how many members there are.

## When to use

Dense sets over a fixed universe: reachability and dataflow analysis in compilers, sieve marks, chess move generation, feature flags, and the visited sets of graph searches over a known node set.

## Pitfalls

The universe must be fixed and known — a bitset cannot grow to fit an unexpected element. It is the wrong choice for a sparse set over a large universe, where a hash set uses far less memory. And the complement is only meaningful against a stated universe size: `~s` sets every bit above it too, so mask the result.
