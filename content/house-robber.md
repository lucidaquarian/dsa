# House robber

## Intuition

A row of houses each holds some money, but robbing two adjacent houses triggers an alarm. The goal is the maximum haul with no two neighbours both chosen. Greedy fails: taking the richest house may block two neighbours worth more together.

At each house there are two options. Skip it and keep the best total from the previous house, or take it and add its value to the best total from two houses back. The larger becomes `best[i]`. This take-or-skip decision is 0/1 knapsack reduced to one dimension.

On the canvas, watch the `best` array fill left to right. Each cell compares the highlighted `skip` and `take` candidates, and the winner recorded at each step is what a reconstruction pass follows backwards to recover which houses were robbed.

## Pseudocode

```text
procedure ROB(houses)
  for i := 0 to n - 1 do
    skip := best[i - 1] if i > 0 else 0
    take := houses[i] + (best[i - 2] if i > 1 else 0)
    best[i] := max(skip, take)
  return best[n - 1]
```

## Complexity

- One pass over the houses with constant work each gives `O(n)` time in every case; the values do not change how many comparisons happen.
- Space is `O(n)` for the `best` table, kept in full so the chosen houses can be reconstructed.
- Only the previous two entries are read, so a rolling pair of variables would give `O(1)` space at the cost of reconstruction.

## When to use

- Choosing items from a sequence with an adjacency constraint, such as non-adjacent array elements.
- As the smallest take-or-skip DP before moving on to knapsack.
- For houses in a circle, run the same algorithm twice, once without the first house and once without the last.
- Reach for interval scheduling DP when items have arbitrary lengths rather than unit adjacency.

## Pitfalls

- Reading `best[i - 2]` when `i = 1` is out of bounds; the `i > 1` guard prevents it.
- An empty array returns `best[-1]`, which is `undefined`; handle `n = 0` explicitly.
- Negative values are never worth taking, and the `max` with `skip` correctly ignores them.
- Taking every other house is not optimal; the visualisation shows irregular patterns of chosen houses.
