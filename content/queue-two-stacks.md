# Queue from two stacks

## Intuition

A stack reverses whatever passes through it. Push 1, 2, 3 and they come back 3, 2, 1. Send that through a second stack and it comes out 1, 2, 3 again. Two stacks, therefore, make a queue.

The arrangement is an inbox and an outbox. Arrivals are pushed onto the inbox, which costs nothing. Departures come off the outbox. When the outbox is empty, the entire inbox is tipped into it — popped one at a time and pushed across — which reverses it, putting the oldest value on top where a pop can reach it.

The tip is the only expensive step, and the discipline is doing it *only* when the outbox is empty. Tipping early interleaves old and new values and breaks the ordering.

What makes the whole thing cheap is that no value is ever moved twice. A value is pushed to the inbox once, crosses to the outbox at most once, and is popped once — three operations over its entire lifetime, no matter how the arrivals and departures interleave. So although a single dequeue can cost O(n), any sequence of n operations costs O(n) in total. That is the difference between "O(n) worst case" and "O(1) amortised", and it is a real difference: the expensive tip has already been paid for by the cheap dequeues that follow.

## Pseudocode

```text
enqueue(v)
  inbox.push(v)                     // always O(1)

dequeue()
  if outbox is empty
    while inbox not empty
      outbox.push(inbox.pop())      // reversed, exactly once
  return outbox.pop()
```

## Complexity

Enqueue is O(1) worst case. Dequeue is O(n) worst case but O(1) amortised, because each value crosses between the stacks at most once. Space is O(n), split across the two stacks.

## When to use

When a queue is needed and only stacks are available — a real constraint in some functional settings, where this is the standard persistent-queue construction. It is also the clearest small example of amortised analysis.

## Pitfalls

Tipping when the outbox is not yet empty destroys the ordering, and is the bug that makes this look like it works on simple tests. The empty case must check both stacks, not just one. And the amortised bound is a bound on sequences, not on individual calls: if the worst single operation matters — a real-time system, say — this is not the structure to reach for.
