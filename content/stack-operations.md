# Stack: push, pop, peek

## Intuition

A stack is a last-in, first-out collection: the most recently added item is the first removed. It models anything with nesting or backtracking, from function calls to undo history.

The displayed implementation stores the stack as a singly linked chain whose `top` is the head. `push` creates a node pointing at the current top and makes it the new top. `pop` reads the top's value, moves `top` to the node below, and returns the value. `peek` reports the top value. Every operation touches only the head of the chain, so none needs a walk.

On the canvas, watch nodes stack upwards on push and vanish from the same end on pop. `peek` highlights the top without changing anything, and popping an empty stack returns `undefined`.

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

Each operation performs a fixed number of pointer reads and writes at the head of the chain, so push, pop, and peek are O(1) in the best, average, and worst cases; the stack's size never affects the cost. Space is O(n) because one node is allocated per element currently held, released only on pop.

## When to use

- Matching nested structures, reversing order, or tracking "where to return to", as in balanced-bracket checking and depth-first search.
- Undo and redo, expression evaluation, and converting recursion into iteration.
- When only the most recent item matters and older items wait beneath it.
- Reach for a queue when items must be handled in arrival order, or a deque when both ends are needed.

## Pitfalls

- Popping or peeking an empty stack returns `undefined`; callers must check rather than assume a number.
- Setting `top ← node` before `node.next ← top` makes the new node point at itself and loses the old contents.
- Confusing `peek` with `pop` in a loop condition either drains the stack or spins forever.
- Storing `undefined` as a value makes the empty-stack signal ambiguous.
