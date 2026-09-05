# Gas station circuit

## Intuition

Stations sit in a ring. Each gives fuel and costs fuel to leave, so all that matters at one is the difference: a gain or a loss. Starting empty, is there a station from which the whole ring can be driven without the tank going negative?

Two observations answer it in one pass.

The first decides *whether*. If the gains and losses total less than zero, no start works, since a circuit spends the same total wherever it begins. If they total zero or more, some start does.

The second decides *which*. Suppose from s the tank first goes negative leaving station i. Then nothing between s and i can start either: each begins empty where the run from s arrived non-negative, so it reaches i with no more fuel — and that run could not pass i. The whole stretch is ruled out at once, and the next candidate is i + 1.

Together one pass suffices: reset the candidate whenever the tank goes negative, and the last candidate standing is the answer if the total allows one. Neither alone is enough — the reset finds *a* start, the total proves it goes all the way round.

## Pseudocode

```text
procedure CAN-COMPLETE(gas, cost)
  total ← 0; tank ← 0; start ← 0
  for i in 0..n−1
    gain ← gas[i] − cost[i]
    total ← total + gain
    tank ← tank + gain
    if tank < 0                          // start cannot reach i + 1
      start ← i + 1                      // and nor can anything between
      tank ← 0
  return total ≥ 0 ? start : −1
```

## Complexity

O(n) time in one pass, O(1) space. The obvious alternative — try each station and drive the ring — is O(n²), and the content of the algorithm is the argument that lets stretches be skipped rather than tried.

## When to use

Circular resource problems where a running total must never go negative: routing under fuel or battery limits, scheduling around a cycle, or any "where in this loop can I begin" question.

## Pitfalls

Forgetting to reset the tank at a new start leaves the old deficit in place and rejects every later candidate. Returning `start` without checking the total reports a station that fails on the far side of the ring. And the argument depends on the ring being driven in one direction only — with a choice of direction it is a different problem.
