# Circular queue on an array

## Intuition

A queue adds at one end and removes at the other, which is what an array is bad at. Taking from the front leaves a hole at index 0, and shuffling down to close it makes each dequeue O(n) — turning the cheapest operation into the most expensive.

Nothing needs to move. Keep an index saying where the front is and let it walk forwards. The values stay put; only the window naming them as live slides along.

That window eventually reaches the end, where the shape earns its name. Rather than stopping, both ends wrap to index 0 and carry on. One modulo does it: the next arrival goes at `(front + size) mod capacity`. The live values then sit in two runs — a tail at the array's end, a head at its start — and that split picture, not any movement of data, is what "circular" means.

One ambiguity needs resolving. Storing only `front` and `rear`, a full queue and an empty one put those indices in the same relation, and nothing tells them apart. The standard fixes are to carry a count, or to leave one slot permanently unused. Neither is more correct: the count costs a word, the empty slot costs a slot.

As with the array stack, a dequeue erases nothing: the value stays until an arrival overwrites it, and is out of the queue only because the indices say so.

## Pseudocode

```text
enqueue(v)
  if size = capacity then fail
  data[(front + size) mod capacity] ← v ; size ← size + 1

dequeue()
  if size = 0 then fail
  v ← data[front]
  front ← (front + 1) mod capacity ; size ← size − 1
  return v
```

## Complexity

O(1) for both operations, with no copying. Space is O(capacity). A naive array queue that shifts on every dequeue is O(n) per removal; one that advances `front` without wrapping is O(1) but leaks the array's front until unusable.

## When to use

Ring buffers, fixed-size work queues, streaming windows over audio or sensor data, and any bounded queue wanted with no allocation.

## Pitfalls

Deriving fullness from `front` and `rear` alone is the classic bug: the queue silently reports itself empty when full. Forgetting a modulo walks off the end. And a bounded queue must decide what pushing into a full buffer means — fail, block, or overwrite the oldest. The last is what most ring buffers want, and is a different structure.
