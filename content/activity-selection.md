# Activity selection

## Intuition

A room, and a list of activities each wanting it for a fixed span. Take as many as you can without
double-booking.

Greed works here, but only with the right key. Sort by finishing time and take every activity that
starts at or after the last one you took finished. The reason is an exchange argument: whatever the
best possible schedule is, its first activity finishes no earlier than the earliest-finishing one,
so swapping that first choice for the earliest finisher leaves a schedule that is still legal and
no smaller. Repeat down the list and the greedy answer is reached without ever losing anything.
Finishing early is exactly the property that matters, because it is what leaves the most room for
whatever comes next.

Two other rules look just as plausible and are wrong. Taking whatever starts first loses to a
single long activity that blocks the whole morning. Taking the shortest first loses to a short one
wedged across the middle of two long ones. The page runs all three on the same timetable so the
gap is a number rather than an assertion.

## Pseudocode

```
sort activities by finishing time
free = 0
for each activity in that order:
  if activity.start >= free:
    take it
    free = activity.end
```

## Complexity

The sort is O(n log n) and dominates; the scan afterwards is one pass, O(n), with a single number
of state. Space is O(1) beyond the sorted list and the answer. If the activities arrive already
sorted by finish — which is common, since that is how a diary is kept — the whole thing is linear.

## When to use

Any single resource with fixed, non-negotiable bookings: one room, one machine, one channel. If
the activities can be moved, or there are several rooms, or they carry weights, this is the wrong
problem and greed stops working — weighted interval scheduling is a dynamic program.

## Pitfalls

Sorting by start, or by duration, and assuming greed still works. Comparing with `>` rather than
`>=` on half-open intervals, which throws away an activity that begins exactly as another ends.
And the answer is a count of activities, not a length of time occupied: greedy maximises how many
fit, and says nothing about how much of the day is used.
