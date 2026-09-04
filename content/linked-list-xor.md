# XOR linked list

## Intuition

A doubly linked list spends two pointers per node to be walkable both ways. The XOR linked list gets that for one, storing not an address but the XOR of *both* neighbours' addresses.

This works because XOR undoes itself: a ⊕ b ⊕ b is a again. If a node holds `prev ⊕ next` and you know which side you arrived from, XOR the stored word with that address and the other neighbour drops out. Arrive from the left, get the right-hand one; arrive from the right, get the left. One field, both directions.

The ends need no special case. Treat "off the end" as address 0, so the head stores `0 ⊕ second` — the second node's address. Walking off the end produces 0, the stopping signal.

The catch is that the field is meaningless alone. A node's word tells you nothing without one of its neighbours, so you cannot start from the middle, and holding a node reference buys nothing — the traversal state is the pair, not the node. That removes most of what a linked list is for.

It is also unusable in most languages. An integer that happens to be a XOR of two addresses hides those pointers from the garbage collector, which then collects nodes still in use; it defeats debuggers and sanitisers; and casting pointers to integers and back is undefined behaviour in C and impossible in safe Rust, Java, Go or Python. Collectors that move objects break it outright.

Learn it as a demonstration that a structure's shape is a choice about what to represent — not as something to build.

## Pseudocode

```text
procedure TRAVERSE(head)
  prev ← 0                          // 0 means "off the end"
  cur ← address(head)
  while cur ≠ 0
    visit(cur)
    next ← read(cur).link XOR prev  // undo the side we came from
    prev ← cur; cur ← next
```

## Complexity

Traversal either way is O(n). Space is one word per node instead of two: half the link overhead of a doubly linked list, and the only thing it wins.

## When to use

Essentially never in production. It appears in embedded work under severe memory pressure, in interviews, and as an illustration of what XOR's self-inverse property buys you.

## Pitfalls

Losing the previous address strands you: the walk cannot resume from a node alone. Insertion and deletion must update both neighbours' words, not only the node's own. And any garbage collector or provenance rule will treat these hidden addresses as absent.
