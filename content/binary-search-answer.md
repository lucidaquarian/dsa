# Binary search on the answer

## Intuition

Binary search is usually taught as something you do to a sorted array. That framing hides its real range.

What binary search needs is a yes/no question whose answer flips exactly once across a range. Sorted arrays qualify — "is the value here at least the target?" is false, false, then true and true forever — but so do many problems with no array in sight.

Take shipping: given package weights that must go out in order, and a fixed number of days, what is the smallest capacity that gets them all away in time? Candidates run from the heaviest package to the total. Ask "does capacity *c* fit?" and the answers are no, no, no, yes, yes, yes. Bisect that.

Two pieces are needed. The **bounds** must put the answer certainly inside. The **check** — greedily filling each day until the next package would overflow, then counting days — must be monotone: if a capacity works, every larger one must too. That monotonicity is the load-bearing part, and where these solutions go wrong.

Notice what the search never does: it never constructs an answer, only tests candidates.

## Pseudocode

```text
procedure LEAST-CAPACITY(w, days)
  lo ← max(w)                               // must carry the heaviest alone
  hi ← sum(w)                               // could carry everything in one day
  while lo < hi
    mid ← ⌊(lo + hi) ÷ 2⌋
    if FITS(w, days, mid) then hi ← mid     // works: nothing larger is needed
    else lo ← mid + 1                       // fails: nothing smaller can work
  return lo

procedure FITS(w, days, cap)
  used ← 1; load ← 0
  for each x in w
    if load + x > cap then used ← used + 1; load ← 0
    load ← load + x
  return used ≤ days
```

## Complexity

O(n log S), where S is the width of the answer range: log S candidates, one pass each. Space is O(1). Walking the range costs O(nS).

## When to use

Minimum-maximum and maximum-minimum questions: least capacity, fewest machines, smallest largest chunk, minimum time to finish. The giveaway is a question asking for the smallest or largest value satisfying a condition, where testing a candidate is far easier than constructing the best one.

## Pitfalls

A check that is not monotone invalidates the method, and it will still return something. Bounds excluding the answer fail silently. And `hi = mid` rather than `mid − 1` keeps a working candidate in range — swapping them loops forever or overshoots.
