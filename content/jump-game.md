# Jump game

## Intuition

Each square holds a number: the furthest a jump from that square may go. Not exactly that far — *up to* that far, which is why shorter hops are always available and the problem is easier than it looks. Can the last square be reached from the first?

The search-shaped answer is to explore: from each square, try every landing it allows. That is a breadth-first search over squares, and it works, but it does far more than the question needs.

One number replaces it. Walk left to right keeping `reach`, the furthest index anything seen so far can get to. At square i, if i is beyond `reach`, nothing can arrive there — and since every later square is further still, nothing can arrive anywhere beyond it either, so the answer is no. Otherwise the square is reachable, and `reach` becomes the larger of itself and i + jumps[i].

What makes that valid is that reachability here has no holes. If `reach` is 7, then squares 1 to 7 are all reachable, not just 7 — a jump of up to 7 can stop anywhere short. So a single furthest point summarises the whole set of reachable squares, and *how* a square was reached never has to be remembered.

The moment `reach` passes the last square the answer is settled, and nothing later can take it back.

## Pseudocode

```text
procedure CAN-JUMP(jumps)
  reach ← 0
  for i in 0..n−1
    if i > reach
      return false                       // nothing gets to i, or past it
    reach ← max(reach, i + jumps[i])
  return true
```

## Complexity

O(n) time and O(1) space, against O(n²) in the worst case for exploring every landing from every square. The variant asking for the *fewest* jumps is also linear, but needs a second marker for where the current jump's range ends.

## When to use

Reachability along a line where each position bounds how far it can send you: coverage checks, whether a sequence of gaps can be crossed, and as the base case of the fewest-jumps and jump-with-cost variants.

## Pitfalls

Assuming the jump must be taken in full turns a solvable board into an unsolvable one. Comparing `i ≥ reach` instead of `i > reach` rejects a square that is exactly reachable. And a zero on the last square is harmless — arriving there is the whole point — while a zero anywhere else is what the reach has to jump over.
