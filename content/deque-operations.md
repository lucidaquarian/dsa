# Deque: push and pop at both ends

## Intuition

A deque (double-ended queue) allows insertion and removal at either end. It generalises both the stack (use one end) and the queue (push at one end, pop at the other), and suits sliding windows and work-stealing schedulers.

The displayed implementation uses a doubly linked chain: each node carries `next` and `prev`, and the deque holds `front` and `rear`. Symmetry is the idea: `pushFront` mirrors `pushBack` and `popFront` mirrors `popBack`, each rewiring one neighbour's link and one end reference. The `prev` pointers make `popBack` constant time; a singly linked chain would need a walk to find the new rear.

On the canvas, watch nodes attach and detach at both edges while arrows in both directions stay consistent. Pushing into an empty deque sets both ends to the same node, and popping the last node clears the opposite end too.

## Pseudocode

```text
structure DEQUE: front ← null, rear ← null

procedure PUSH-FRONT(value)
  node ← new Node(value)
  node.next ← front
  if front ≠ null then front.prev ← node else rear ← node
  front ← node

procedure POP-FRONT()
  if front = null then return undefined
  value ← front.value
  front ← front.next
  if front ≠ null then front.prev ← null else rear ← null
  return value

PUSH-BACK and POP-BACK mirror these using rear and prev
```

## Complexity

Each operation updates a constant number of pointers at one end and never walks the chain, so all four are O(1) in the best, average, and worst cases. Space is O(n), one node per element held; each node stores two links rather than one, doubling the pointer overhead compared with a singly linked queue.

## When to use

- Sliding-window maximum and minimum, where indices are pushed at the back and expired ones popped from the front.
- 0-1 breadth-first search, which pushes zero-cost edges to the front and unit-cost edges to the back.
- Any workload needing both stack and queue behaviour on one collection.
- Reach for a plain stack or queue when only one access pattern is needed.

## Pitfalls

- Popping the last element must reset the other end; the canvas shows a dangling `rear` if `front` becomes `null` without it.
- Forgetting `front.prev ← null` after a pop leaves a link to the removed node.
- Updating `front` before linking `front.prev ← node` connects the new node to itself.
- Empty pops return `undefined`, which callers must distinguish from a stored value.
