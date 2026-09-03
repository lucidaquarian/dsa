# Queue: enqueue, dequeue, peek

## Intuition

A queue is a first-in, first-out collection: items leave in the order they arrived. It models waiting lines, task scheduling, and the frontier of a breadth-first search.

The displayed implementation is a singly linked chain with two references. `rear` points at the last node so `enqueue` can attach a new node in one step; `front` points at the first node so `dequeue` can detach it in one step. Holding both ends is what makes each operation constant time; with only a head pointer, adding at the back would need a full walk.

On the canvas, watch nodes join at the rear and leave from the front, so each node drifts from one end to the other. The transitions around emptiness matter: the first enqueue sets both references to the same node, and dequeuing the last node resets `rear` to `null`.

## Pseudocode

```text
structure QUEUE: front ← null, rear ← null

procedure ENQUEUE(value)
  node ← new Node(value)
  if rear = null then front ← node
  else rear.next ← node
  rear ← node

procedure DEQUEUE()
  if front = null then return undefined
  value ← front.value
  front ← front.next
  if front = null then rear ← null
  return value

procedure PEEK()
  return front.value, or undefined if front = null
```

## Complexity

Every operation touches at most two nodes and a couple of pointers, so enqueue, dequeue, and peek are O(1) in the best, average, and worst cases regardless of length. Space is O(n), one node per element currently queued, released as items are dequeued.

## When to use

- Breadth-first search and level-order traversal, where the frontier is processed in discovery order.
- Producer and consumer buffers, job scheduling, and any fairness rule based on arrival time.
- Simulations of waiting lines.
- Reach for a stack when the newest item should go first, or a priority queue when order depends on a key.

## Pitfalls

- Forgetting to reset `rear` when the last node is dequeued leaves it dangling, so the next enqueue is lost.
- An array queue using `shift` costs O(n) per dequeue; the linked version avoids this.
- Dequeuing an empty queue returns `undefined`; callers must not treat that as a value.
- Enqueuing when `rear` is `null` must also set `front`, otherwise the queue looks empty while holding an element.
