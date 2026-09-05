# Merging intervals

## Intuition

Given a pile of bookings, which stretches of time are busy? Two bookings that overlap, or that meet exactly end to end, are one continuous stretch; a gap between them is a real gap.

Unsorted this is awkward: any booking might extend any other, so each has to be compared with every stretch so far. Sorting by start removes that. Once the starts are in order, the only stretch a new booking can touch is the one currently open — every closed stretch ends before the open one began, and the new booking starts later than everything seen.

So the pass is: open a block on the first booking. For each one after it, either it starts at or before the open block's end — in which case it belongs, and the block stretches to whichever end is later — or it starts after, in which case there is a gap, the block can never grow again, and a new one opens.

The "whichever end is later" matters: a booking wholly inside the open block still merges, and merging it must not shrink the block — the bug that comes of writing `open.end = next.end` rather than taking the maximum.

Whether touching counts as merging is a convention, not a fact. With half-open times 1–4 and 4–7 share no minute but leave no gap, and this page joins them.

## Pseudocode

```text
procedure MERGE(list)
  sort list by start
  out ← [list[0]]
  for next in list[1..]
    open ← last of out
    if next.start ≤ open.end
      open.end ← max(open.end, next.end)  // overlapping or touching
    else
      append next to out                  // a gap: a new block
  return out
```

## Complexity

O(n log n), all of it the sort; the pass itself is linear and the output is at most n blocks. O(n) space for the result, or O(1) beyond it if the merge is done in place over the sorted array.

## When to use

Calendar systems, coalescing address ranges, compacting free lists, and as the first step of almost any interval question: most become easy once the input is a set of disjoint blocks.

## Pitfalls

Sorting by end time instead of start breaks the invariant that makes one pass enough. Taking `next.end` rather than the maximum silently swallows the longer booking. And the convention for touching intervals has to be decided deliberately: an off-by-one here merges bookings that should stay apart, or leaves a room looking double-booked when it is not.
