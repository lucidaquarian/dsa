# Minimum meeting rooms

## Intuition

The same bookings, a different question: how many rooms are needed so none of them clash? That is not about any single booking but about the busiest instant, and the answer is the largest number running at the same time.

Put that way, the intervals stop being intervals. Only the moments when the count changes matter: an arrival puts it up by one, a departure down by one. So sort the starts, sort the ends, and walk both lists together taking whichever comes next. The running count is the rooms in use, and its peak is the answer.

Sorting the departures separately from their own arrivals is the surprising part. The pairing is thrown away and it does not matter: to count how many run at once it is enough to know that *some* booking ended, not which. That is the sweep line in miniature — reduce shapes to events, then walk them in order.

Ties settle the convention: with half-open times a departure at 4 and an arrival at 4 free a room and refill it, so the count never rises. Taking the departure first is what makes that happen.

The peak is not merely a lower bound but achievable — everywhere else fewer are running, so a free room always exists.

## Pseudocode

```text
procedure ROOMS(list)
  starts ← sorted start times
  ends   ← sorted end times
  open ← 0; most ← 0; s ← 0; e ← 0
  while s < |starts|
    if starts[s] < ends[e]
      open ← open + 1; s ← s + 1         // an arrival
    else
      open ← open − 1; e ← e + 1         // a departure frees a room
    most ← max(most, open)
  return most
```

## Complexity

O(n log n) for the two sorts, O(n) for the walk, O(n) space for the endpoint lists. A heap of end times costs the same and also says *which* room each booking takes, which this version does not.

## When to use

Room and resource allocation, peak concurrency in a log, simultaneous connections — anywhere the question is "how many at once" rather than "which with which".

## Pitfalls

Comparing with `≤` instead of `<` counts a departure as overlapping the arrival that replaces it. Stopping the walk when the ends run out rather than the starts is the other way to lose the count. And the answer is a count, not a schedule: knowing three rooms are needed says nothing about which booking goes where.
