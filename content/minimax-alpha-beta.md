# Minimax with alpha-beta pruning

## Intuition

A game tree alternates between two players. Its leaves are finished positions scored from MAX's view; MAX takes the largest score its children offer, MIN the smallest, because MIN is choosing too. Minimax scores every leaf, since no node can decide until its children are known.

Most of that work is wasted, and two numbers say why. Carry alpha, the best MAX has secured above, and beta, the best MIN has. When they meet, the player above has a better option elsewhere and will never come down this branch: nothing the remaining children hold can change anything, so stop.

The subtlety is that a cut node's value may be wrong — it is only a bound, and a bound is enough because the parent has stopped caring. The root's value is not a bound: it is exactly what minimax returns. So pruning is invisible in the answer, and the only evidence of it is a count — leaves scored with pruning against leaves scored without.

## Pseudocode

```text
ALPHABETA(node, maximising, α, β)
  if node is a leaf then return score(node)
  best ← −∞ if maximising else +∞
  for child in node.children
    v ← ALPHABETA(child, not maximising, α, β)
    if maximising then best ← max(best, v); α ← max(α, best)
    else best ← min(best, v); β ← min(β, best)
    if α ≥ β then break
  return best
```

## Complexity

Minimax visits every node: with branching factor b and depth d, O(bᵈ) leaves. Alpha-beta returns the same value, and what it saves depends on move order alone. At worst it prunes nothing and stays O(bᵈ); with the best child first everywhere it reaches O(b^(d/2)) — the square root, so twice the depth for the same work. Random order lands near O(b^(3d/4)). Space is O(d).

## When to use

- Two-player zero-sum games of perfect information: draughts, chess, connect four.
- Always in preference to plain minimax: one comparison per child, and the answer is unchanged.
- Not for games of chance or hidden information.

## Pitfalls

- Move ordering is the whole game: search a promising child first, from a shallow search or a remembered best move, or the cutoffs rarely fire.
- A cut node returns a bound, so storing it as exact in a transposition table is wrong unless its direction is stored too.
- Cutting on a strict inequality rather than α ≥ β still returns the right answer while pruning less, which no test of the answer sees.
