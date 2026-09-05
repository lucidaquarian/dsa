# Egg drop

## Intuition

There is a floor above which a dropped egg breaks and below which it survives. You want the fewest drops **guaranteed** to find it — not on a lucky guess, but however unluckily it turns out.

With one egg you have no choice: break it and you learn nothing more, so you walk up from the bottom. Ten floors costs ten drops. With unlimited eggs it is binary search, ⌈log₂(*k*+1)⌉ drops.

Two eggs sits between, and why it does not simply halve is the lesson. Drop from floor 5, the egg breaks, and you are back to walking floors 1 to 4 with your last egg. The first drop bought information at the risk of the thing buying it.

Let dp[*e*][*k*] be the answer for *e* eggs and *k* floors. Try every floor *f* to drop from first. Either it breaks — *e*−1 eggs and the *f*−1 floors below — or it holds — *e* eggs and the *k*−*f* above. You do not choose which, so you must survive the worse, and pay one drop for the attempt.

That "worse of the two" makes it a minimax rather than an ordinary optimisation. The answer lands near √*k* for two eggs, because each attempt steps up by one less than the last. The famous case is two eggs and a hundred floors: 14, since 14 + 13 + … + 1 = 105.

## Pseudocode

```text
dp[1][k] ← k
for e ← 2 to eggs
  for k ← 1 to floors
    dp[e][k] ← min over f in [1, k] of
        1 + max(dp[e−1][f−1], dp[e][k−f])
```

## Complexity

O(*e*·*k*²) time and O(*e*·*k*) space: every cell tries every floor. A binary search on the split brings it to O(*e*·*k* log *k*); the dual formulation, asking how many floors *d* drops can cover, does better still.

## When to use

The pattern, not the puzzle: any search where a probe can destroy your ability to probe again and the cost is the worst case. Testing a destructive threshold is the honest instance.

## Pitfalls

Taking the min of the two branches instead of the max, which quietly answers a different question — the luckiest case. Assuming the optimal first drop is the middle floor. And starting the eggs at zero rather than one, since dp[0][*k*] is not zero, it is impossible.
