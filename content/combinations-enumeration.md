# All combinations

## Intuition

Choosing k values from n, where order does not matter, differs from the other two enumerations in one way that decides the design: the same selection can be reached by several paths. Picking 3 then 5 is the same combination as 5 then 3, and a walk allowing both produces every answer k! times over.

The fix is not to filter duplicates afterwards but to make them impossible. Order the values and let each call only look *forwards* from the last index taken. Every combination then has exactly one increasing path to it, and the walk produces each once, in sorted order, with no set of seen answers to maintain.

That leaves one genuine prune, the only place in these three pages where a branch is cut. If four values remain and three are still needed, starting from the second-to-last is hopeless: there will not be enough left to finish. Those starts are abandoned before the call is made, which is why the tree is visibly narrower on the right than on the left.

The prune changes no answer — a hopeless branch would have found nothing — so its whole effect is on the number of calls. That is the only place a test can catch it going missing.

## Pseudocode

```text
procedure GO(start, chosen)
  if |chosen| = k
    emit chosen
    return
  for i from start to n − 1
    if n − i < k − |chosen|
      break                              // too few values left to finish
    GO(i + 1, chosen + [values[i]])      // only ever look forwards
```

## Complexity

O(k · C(n,k)) time, which is the size of the output and cannot be beaten. O(k) space for the call stack and the selection being built. Without the look-forwards rule it would be O(n!/(n−k)!) — every ordering of every combination — so the rule is a factor of k! saved, not a nicety.

## When to use

Any exhaustive check over fixed-size selections: every pair of points, every three-card hand, every subset of features of a given size. When only the count is wanted, the binomial coefficient answers it without enumerating anything.

## Pitfalls

Passing `i` instead of `i + 1` quietly allows a value to be chosen twice, enumerating multisets rather than combinations. Omitting the cut-off leaves the answers right and the work higher, so no correctness test fails. And with duplicate values the increasing-index rule no longer gives distinct combinations — equal values must be skipped at the same level.
