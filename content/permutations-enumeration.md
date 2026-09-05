# All permutations

## Intuition

An arrangement is built one place at a time. The first place can hold any of the n values; the second, any of the n − 1 still free; and so on down to a single choice for the last. The tree of those decisions narrows by exactly one branch at every level, and its leaves are the arrangements.

That narrowing is where the factorial comes from. Nothing in the code multiplies anything: the branching factor falls from n to n − 1 to n − 2, and the product of those numbers is the leaf count. Reading n! off the picture rather than off a formula is the point of drawing the tree at all.

Nothing is rejected here either. Every path uses each value once by construction: a value is marked used before the call and unmarked after it, and that marking is not pruning but what makes the branch legal at all. Miss the unmarking and later branches lose values they were entitled to.

Output order follows the order the values are tried, so sorted values give the arrangements in lexicographic order, free.

Beyond about eight values this stops being usable — 8! is forty thousand, 12! is half a billion. When the question is which arrangement is *best*, this tree is the thing to prune, and that is branch-and-bound.

## Pseudocode

```text
procedure GO(chosen)
  if |chosen| = n
    emit chosen
    return
  for v in values
    if v is used
      continue                           // already placed on this path
    mark v used
    GO(chosen + [v])
    unmark v                             // free it again for the sibling branches
```

## Complexity

O(n · n!) time, since each of the n! arrangements is n long. O(n) space for the call stack and the used-set, plus the output. Internal calls add up to fewer than 2 · n! nodes, so the tree is dominated by its leaves.

## When to use

Exhaustive search over orderings when n is small: brute-force travelling salesman on a few cities, puzzles, or testing a claim against every permutation. For one permutation by index, or the next in order, direct algorithms avoid generating the rest.

## Pitfalls

Forgetting to unmark is the classic bug and it silently loses arrangements rather than crashing. Duplicate values break the one-path-per-answer property, giving repeats unless equal values are skipped at the same level. And recursion depth is n, so it is the width — the factorial — that hurts, not the depth.
