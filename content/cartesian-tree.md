# Cartesian tree (monotonic stack build)

## Intuition

A Cartesian tree over a sequence is the binary tree whose in-order walk gives the sequence back, and whose values obey the heap rule: every parent outranks its children. Those two demands fix it completely. The largest value must be the root, that splits the sequence in two, and the argument repeats on each side.

That is exactly a treap whose priorities are the values themselves, with positions as the keys. Inserting in position order and rotating each new node up while it outranks its parent builds the same tree, at a rotation per level climbed.

The stack build gets there in one pass. A new value sits to the right of everything placed so far, so it can only enter along the right spine, which holds decreasing values upwards. Pop every spine node smaller than it; the last one popped becomes its left subtree, carrying that subtree along. Hang the new node where the popping stopped. This is the monotonic stack of next greater element, working for the same reason: once a value is outranked, nothing later can hang off it.

## Pseudocode

```text
BUILD(a)
  stack ← empty, root ← null      // the spine, decreasing upwards
  for x in a
    last ← null
    while stack not empty and stack.top.value < x
      last ← stack.pop()
    node ← new node holding x
    if stack not empty then stack.top.right ← node else root ← node
    node.left ← last
    stack.push(node)
  return root
```

## Complexity

Every element is pushed once and popped at most once, so however many nodes one step lifts, the pops total under n: O(n) time, amortised as any monotonic stack is, and O(n) space. Repeated insertion instead costs O(n log n) expected on a shuffled sequence and O(n²) on a sorted one — the case the stack finishes fastest of all.

## When to use

- Range minimum queries: the minimum of a range is the lowest common ancestor of its ends.
- Recovering the divide-and-conquer structure a sequence implies, as largest rectangle in a histogram does.
- Building a treap whose priorities are known rather than drawn.

## Pitfalls

- Equal values leave the shape depending on whether the comparison is strict; break ties by position if the tree must be unique.
- The stack holds nodes, not bare values: a popped node brings its subtree along.
- Hanging that subtree on the right still satisfies the heap rule, so only an in-order check catches it.
