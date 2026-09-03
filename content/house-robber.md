# House robber

## Intuition

A row of houses each holds some money, but robbing two adjacent houses triggers an alarm. The goal is the maximum haul with no two neighbours both chosen.

At each house there are two options. Skip it and keep the best total from the previous house, or take it and add its value to the best total from two houses back. The larger becomes `best[i]`. This take-or-skip decision is 0/1 knapsack in one dimension.

On the canvas, watch the `best` array fill left to right. Each cell compares the highlighted `skip` and `take` candidates; a reconstruction pass follows the recorded winners backwards to recover the houses robbed.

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

- One pass with constant work per house gives `O(n)` time in every case.
- Space is `O(n)` for the `best` table, kept in full so the chosen houses can be reconstructed.
- Only the previous two entries are read, so two rolling variables would give `O(1)` space without reconstruction.

## When to use

- Choosing items from a sequence with an adjacency constraint.
- As the smallest take-or-skip DP before moving on to knapsack.
- For a circular street, run it twice, dropping the first house and then the last.

## Pitfalls

- Reading `best[i - 2]` when `i = 1` is out of bounds; the `i > 1` guard prevents it.
- An empty array returns `best[-1]`, which is `undefined`; handle `n = 0` explicitly.
- Taking every other house is not always optimal; the visualisation shows irregular patterns of chosen houses.
