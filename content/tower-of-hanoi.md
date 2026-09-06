# Tower of Hanoi

## Intuition

Three pegs, a stack of discs on the first, largest at the bottom. Move them all to the third, one
at a time, never resting a larger disc on a smaller one.

Look at the largest disc. It has to get from the first peg to the third, and it can only do that
when the third peg is empty and nothing sits on top of it — which means every other disc has to be
somewhere else first, and the only somewhere else is the middle peg. So the whole problem is
forced: move the top n − 1 discs to the middle, move the largest across, move the n − 1 back on
top of it.

That is the entire algorithm, and it is a definition rather than a strategy. Each of the two
smaller jobs is the same problem with one fewer disc and the pegs renamed, so the code is three
lines and the argument is one paragraph.

The cost falls out of the same recursion. Let T(n) be the moves needed. Then T(n) = 2T(n − 1) + 1
with T(0) = 0, so T(n) = 2ⁿ − 1: sixty-three moves for six discs, over a thousand for ten.

## Pseudocode

```
hanoi(n, from, to, via):
  if n == 0: return
  hanoi(n - 1, from, via, to)
  move one disc from -> to
  hanoi(n - 1, via, to, from)
```

## Complexity

T(n) = 2T(n − 1) + 1 unrolls to 2ⁿ − 1 moves, and no shorter solution exists: the largest disc
must move at least once, and before and after it moves the other n − 1 must be stacked somewhere,
which costs T(n − 1) each time. Time is therefore Θ(2ⁿ). Space is the recursion stack, n + 1 frames
deep, so Θ(n) — the moves are exponential but the memory is not.

## When to use

As the shortest honest example of a recursion whose subproblems are the same shape as the whole,
and of a problem whose optimal cost is exponential for reasons you can state in a sentence.

## Pitfalls

Swapping `to` and `via` in either recursive call still produces legal moves and never finishes.
Writing the base case as n == 1 works but hides the symmetry. And the puzzle's fame as a
"brain teaser" is misleading: there is exactly one shortest solution and no searching to do.
