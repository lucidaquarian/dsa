# Remove duplicates from a sorted list

## Intuition

In a sorted list every run of equal values is contiguous, so a duplicate is always the node directly after the one it copies. That collapses the whole question — "have I seen this value before?" — into a comparison between neighbours, and a comparison between neighbours needs no memory at all.

Walk a single pointer along the list. If the current node and the one after it hold the same value, unlink the second by pointing past it. Otherwise step forward. That is the entire method.

The one detail that decides whether it works is what happens after a removal: the pointer stays where it is. Three or four copies in a row are common, and moving on after cutting one of them would leave the rest. Staying put means the same node keeps looking at whatever has slid into the position after it, until its neighbour finally differs. Only then does the walk advance.

Doing this on an unsorted list would need a set of values already seen, which costs O(n) space, or a nested scan, which costs O(n²) time. Sortedness is what buys the constant-space single pass, and it is worth being explicit that the method quietly depends on it.

## Pseudocode

```text
procedure REMOVE_DUPLICATES(head)
  cur ← head
  while cur ≠ null and cur.next ≠ null
    if cur.value = cur.next.value
      cur.next ← cur.next.next              // drop the copy, do not advance
    else
      cur ← cur.next                        // values differ, move on
  return head
```

## Complexity

O(n) time: each node is either stepped over once or unlinked once, and neither happens twice. O(1) space — one pointer, no set, no second list. The comparisons number n − 1 exactly.

## When to use

After any sort, to reduce a list to its distinct values; as the tidy-up step in a merge that may produce runs; and wherever an array's in-place unique pass is wanted but the data lives in nodes.

## Pitfalls

Advancing after a removal is the classic bug, and it survives every test whose duplicates come in pairs. Testing the current node against the previous one instead of the next needs an extra pointer and gets the head case wrong. If the nodes are heap-allocated, the unlinked one still needs freeing — the relink alone only makes it unreachable.
