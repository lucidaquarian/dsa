# Recursion tree and call stack

## Intuition

A recursive run has two shapes, and they are not the same one.

The **call stack** is what the machine holds: each call in progress, waiting for the calls it made to answer, and gone the moment it returns. At any instant it is one path from the first call down to wherever the work is, so its greatest depth is what the recursion costs in memory.

The **tree of calls** is the history: every call ever made is a node, its children the calls it made, nothing removed. Its size is what the recursion costs in time.

Three functions, three shapes. Factorial calls itself once on a problem one smaller: the tree is a chain of length n, the stack reaches n deep, and the two pictures coincide. Fast exponentiation also calls once, but on *half* the problem, so its chain is log n long. Fibonacci calls itself twice and branches — 25 nodes for fib(6), while the stack never holds more than 6.

That gap is the point. A branching tree can be exponentially larger than the deepest stack, and it repeats itself: fib(4) is worked out from scratch more than once, and everything beneath it with it. Remembering answers collapses the tree to one node per distinct argument, which is all memoisation is.

## Pseudocode

```text
procedure FIB(n)                       // two children: the tree branches
  if n ≤ 1 return n
  return FIB(n − 1) + FIB(n − 2)

procedure FACTORIAL(n)                 // one child: a chain
  if n ≤ 1 return 1
  return n × FACTORIAL(n − 1)

procedure POWER(base, n)               // one child, half the problem
  if n = 0 return 1
  half ← POWER(base, ⌊n / 2⌋)
  return n even ? half² : half² × base
```

## Complexity

Time is the node count: n for factorial, ⌊log n⌋ + 2 for halving, about φⁿ for Fibonacci. Space is the deepest the stack goes: n, log n, and n again — Fibonacci's stack stays shallow though its tree is enormous.

## When to use

Reading a recursive function before optimising it. A chain suggests a loop instead; a branching tree with repeated arguments is the signal for memoisation.

## Pitfalls

Confusing the two gives wrong estimates both ways: reading Fibonacci's time off its stack depth badly underestimates it, and reading a chain's memory off its tree is right by coincidence. Deep chains are where stack overflows come from — a limit on n, not on total work.
