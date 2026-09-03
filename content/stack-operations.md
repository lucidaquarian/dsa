# Stack: push, pop, peek

## Intuition

A stack is a last-in, first-out collection: the most recently added item is the first removed. It models nesting and backtracking, from function calls to undo history.

The displayed implementation is a singly linked chain whose `top` is the head. `push` creates a node pointing at the current top and makes it the new top. `pop` reads the top's value, moves `top` to the node below, and returns it. `peek` reports the top value. Every operation touches only the head, so none needs a walk.

On the canvas, watch nodes stack upwards on push and vanish from the same end on pop.

## Pseudocode

```text
structure STACK: top ← null

procedure PUSH(value)
  node ← new Node(value)
  node.next ← top
  top ← node

procedure POP()
  if top = null then return undefined
  value ← top.value
  top ← top.next
  return value

procedure PEEK()
  return top.value, or undefined if top = null
```

## Complexity

Each operation performs a fixed number of pointer reads and writes at the head, so push, pop, and peek are O(1) in the best, average, and worst cases; the stack's size never affects the cost. Space is O(n) because one node is allocated per element currently held, released only on pop.

## When to use

- Nested structures and "where to return to", as in bracket checking and depth-first search.
- Undo history, expression evaluation, and converting recursion into iteration.
- Reach for a queue when items must be handled in arrival order, or a deque when both ends are needed.

## Pitfalls

- Popping or peeking an empty stack returns `undefined`; callers must check for it.
- Setting `top ← node` before `node.next ← top` makes the new node point at itself.
- Confusing `peek` with `pop` in a loop condition drains the stack or spins forever.
