# Merge two sorted lists

## Intuition

Two linked lists, each already in order. Combining them needs far less work than sorting from scratch, because most of the ordering is already known.

Look only at the two front nodes. Whichever is smaller is the smallest value left anywhere: nothing behind it in its own list can be smaller, and nothing in the other list can be either, since that list's front is larger. So it goes next, and its list advances.

When one list runs out, the other's remaining nodes are all in order and all larger than everything placed so far, so the entire tail attaches in one move with no further comparisons.

On a linked list this costs nothing in space. There is no second array to write into: the nodes stay where they are and only the `next` pointers change. That is what makes merge sort on a list an O(1)-space algorithm while merge sort on an array is not.

Two details matter more than they look. Taking from the *first* list when the fronts are equal is what makes the merge stable, and any merge sort built on it too. And a dummy head node, thrown away at the end, removes the special case of attaching the very first node.

## Pseudocode

```text
procedure MERGE-SORTED(a, b)
  stub ← a node whose next is null
  tail ← stub
  while a ≠ null and b ≠ null
    if a.value ≤ b.value then                // ≤, not <, to stay stable
      tail.next ← a; a ← a.next
    else
      tail.next ← b; b ← b.next
    tail ← tail.next
  tail.next ← (a ≠ null ? a : b)             // the rest is already in order
  return stub.next
```

## Complexity

O(n + m) time — one comparison per node placed while both lists are running, and none for the tail. O(1) space: no allocation, only relinking. On arrays the same merge needs O(n + m) scratch space.

## When to use

Combining sorted streams or feeds, and as the core of merge sort on a list. The k-way version, merging many lists at once with a heap over their fronts, is how sorted files too large for memory are combined.

## Pitfalls

Using `<` instead of `≤` loses stability while still merging correctly. Forgetting to attach the remaining tail silently truncates the result. And without the dummy head, the first node needs a special case that is easy to get subtly wrong.
