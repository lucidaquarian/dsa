# Subset sum by backtracking

## Intuition

Given positive values and a target, is there a subset adding to exactly the target? Each value is in or out, so the choices form a binary tree of 2ⁿ leaves. Walking all of it is hopeless beyond about thirty values, and the interesting part is not the walk but the two tests that drop whole branches unexamined.

The first fires when the running sum is already past the target. Every value is positive, so nothing below can bring it back down: the whole subtree is dead and is cut.

The second looks the other way. Keep the sum of everything from here to the end; if the running sum plus that remainder still falls short, then even taking all of it cannot reach the target, and again the subtree is dead.

Both tests are cheap and exact: neither ever cuts a branch containing an answer. That makes them pruning rather than heuristics, and the result a proof either way — a walk ending without success has not failed to find a subset, it has established that none exists. Sorting largest-first makes the over-target test fire sooner, a one-line change that often cuts the work dramatically.

## Pseudocode

```text
procedure GO(i, sum)
  if sum = target return true                  // done, whatever is left over
  if i = n or sum > target return false
  if sum + rest[i] < target return false       // rest[i] = values[i..n−1]
  if GO(i + 1, sum + values[i]) return true    // take it
  return GO(i + 1, sum)                        // or leave it
```

## Complexity

O(2ⁿ) time in the worst case, O(n) space for the call stack. Pruning does not change that bound — an adversarial input still explores everything — but on ordinary inputs it turns a hopeless search into an instant one.

## When to use

Small n, or large values where a table would be enormous: the table costs O(n·target), so a target in the millions makes dynamic programming the expensive option and this the cheap one. Also when the subset itself is wanted, since the walk holds one as it goes.

## Pitfalls

Both prunings assume positive values; with negatives a sum past the target can come back down, and the over-target test silently cuts real answers. Forgetting to undo a taken value leaves it in the subset for the branch meant to leave it out. And testing for the target only at the end of the list misses subsets that finish early.
