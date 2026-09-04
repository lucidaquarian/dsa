# Stack on an array

## Intuition

A stack only adds and removes at one end, which is what an array is good at. Reserve a block of memory and keep a count of how many slots are in use. Pushing writes at that count and increases it; popping decreases it and reads what is there. No allocation, no pointer to follow.

Against a linked stack the difference is constants, not complexity — both are O(1). But the array version does one write where the linked one allocates, and its values sit next to each other, so walking it is a cache-friendly scan rather than a chase through the heap. For something used as heavily as a stack, that gap is large in practice.

The thing worth staring at is what popping does *not* do. It moves the count down and returns the value; it does not erase the slot. The value sits there until a later push overwrites it. That is fine — the count defines the stack, and anything at or above it is outside it. But it means reading past the top returns something plausible, which is why that bug survives casual testing.

The cost is the fixed block. When the count reaches capacity there is no next slot, and unlike a linked stack there is no node to allocate. The usual answer is to grow into a larger array and copy, doubling each time — the bargain a dynamic array makes.

## Pseudocode

```text
push(v)
  if top = capacity then grow or fail
  data[top] ← v ; top ← top + 1

pop()
  if top = 0 then fail
  top ← top − 1
  return data[top]        // the slot is not cleared

peek() = data[top − 1]
```

## Complexity

O(1) for push, pop and peek. Doubling makes push O(1) amortised, the occasional copy costing O(n). Space is O(capacity): the unused tail is the price of contiguity.

## When to use

Almost always, over a linked stack: call stacks, undo history, depth-first search, expression parsing. Prefer the linked version only when a hard bound on the worst single operation matters more than the average.

## Pitfalls

Reading `data[top]` rather than `data[top - 1]` returns a stale value rather than crashing. Forgetting the empty check underflows the count. And if the elements are references, leaving them after a pop keeps them alive for the collector — a real leak in a long-lived stack, and the one case where clearing the slot earns its keep.
