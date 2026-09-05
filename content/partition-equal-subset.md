# Equal partition by table

## Intuition

Can a list of positive whole numbers be split into two groups with the same sum? If the total is odd the answer is no immediately, since half of an odd number is not whole. Otherwise the question is whether some subset adds to exactly half the total — subset sum again, with the target chosen for us.

The backtracking page answers that by walking the tree of in-or-out choices. This one fills a table instead. Row i, column s holds one fact: can the first i values make exactly s? The bottom of column *half* is the answer.

Each cell is decided by two cells in the row above and nothing else: either s was already reachable without the newest value, or it becomes reachable by adding that value to s − value, which the row above has settled. Nothing is revisited and nothing depends on a cell below or to the right, so one sweep fills everything.

That is the trade. The walk may be lucky and stop at the first subset it stumbles on, or unlucky and explore nearly the whole tree; the table always costs n × half whatever the values are. Which is cheaper depends on the input, and the page shows both numbers for the same values.

## Pseudocode

```text
procedure CAN-PARTITION(values)
  total ← sum(values)
  if total is odd return false
  half ← total / 2
  dp[i][0] ← true for every i             // zero needs nothing
  for i in 1..n
    for s in 1..half
      dp[i][s] ← dp[i−1][s]                            // skip values[i−1]
                 or (values[i−1] ≤ s and dp[i−1][s − values[i−1]])
  return dp[n][half]
```

## Complexity

O(n·half) time and space, which is *pseudo-polynomial*: the cost depends on the size of the numbers, not only how many. Six values summing to a million make three million cells. Keeping one row and sweeping it right to left drops the space to O(half).

## When to use

When the numbers are small and n is large, which is exactly where backtracking suffers. The same table answers the general subset sum question, and the knapsack problems are the same idea with values attached.

## Pitfalls

The odd-total shortcut is easy to forget and turns an instant answer into a full table. Sweeping the one-row version left to right instead of right to left lets a value be used twice, which quietly solves a different problem. And the table says only *whether* a split exists — recovering the actual groups means walking back through it.
