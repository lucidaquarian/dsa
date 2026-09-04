# Merge sort on a list

## Intuition

Merge sort is the natural sort for a linked list, and it comes out better here than on an array.

On an array, merging two sorted halves needs somewhere to put the result, so merge sort carries O(n) scratch space. On a list it does not: merging is pure relinking and the nodes never move. The recursion stack is then the only overhead — and even that can go.

The recursive version splits the list in half with the slow-and-fast walk, sorts each half, and merges — costing O(log n) stack. The bottom-up version below avoids splitting entirely.

Treat every node as a sorted run of one. Merge neighbouring runs into runs of two, those into four, and so on until one run covers the list. Each pass walks the list once, cutting off runs of the current width and merging them in pairs — nothing to split, nothing to remember. The run length doubles every pass, so there are log n passes and n log n work, in O(1) space.

That is why merge sort, not quick sort, is the answer for lists. Quick sort partitions around a pivot, which wants random access; a list gives none, and its worst case is worse.

## Pseudocode

```text
procedure SORT-LIST(head)
  width ← 1
  loop
    rest ← head; merged ← null; tail ← null; runs ← 0
    while rest ≠ null
      runs ← runs + 1
      left ← rest
      right ← CUT(left, width)               // sever the first width nodes
      rest ← CUT(right, width)               // and the width after those
      piece ← MERGE-SORTED(left, right)
      attach piece to merged, tracking tail
    head ← merged
    if runs ≤ 1 then return head             // one run left means sorted
    width ← width × 2
```

## Complexity

O(n log n) in every case — log n passes, each walking the list once — and O(1) space bottom-up, or O(log n) recursively. Stable, because the merge is.

## When to use

Sorting any linked structure, and data too large for memory: the same doubling-pass structure is how external merge sort works over files. It is what `std::list::sort` does.

## Pitfalls

Cutting a run must actually sever the link, or the merge walks into the next run and produces one long list instead of pairs. The loop ends when a pass finds a single run, not when the width exceeds n — those differ on lengths that are not powers of two.
