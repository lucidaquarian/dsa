# Gnome sort

## Intuition

Insertion sort has two nested loops: an outer one walking forward through the array, and an inner one shifting each new value back into place. Gnome sort has one loop, and does exactly the same work.

The idea is a single position that moves both ways. Look at the pair behind you. If it is in order, step forward. If it is not, swap it and step *back*, carrying the out-of-place value with you until it settles. At the front of the array there is nothing behind, so step forward.

That is the whole algorithm — three lines and no nested loop. The name comes from a garden gnome sorting flower pots by exactly this method: shuffling back and forth along the row until every neighbouring pair is in order.

What makes it worth studying is that it is not merely *similar* to insertion sort — it performs an identical sequence of swaps. Every backward step is a swap and every swap is a backward step, so the number of backward steps equals the number of inversions in the input, which is precisely what insertion sort costs. The loop structure changed; the work did not.

The forward steps are the extra cost: the position re-walks ground it has already covered after each descent.

## Pseudocode

```text
procedure GNOME-SORT(a)
  i ← 0
  while i < length(a)
    if i = 0 or a[i − 1] ≤ a[i] then
      i ← i + 1                             // in order: step forward
    else
      swap a[i − 1], a[i]                   // out of order: swap...
      i ← i − 1                             // ...and walk back with it
```

## Complexity

O(n²) average and worst case, O(n) on sorted input. O(1) space, and stable, since only strictly out-of-order neighbours are swapped. Swaps equal the inversion count exactly.

## When to use

As a teaching device, and occasionally where code size matters more than speed — it is about as short as a correct sort gets. The single-position structure also makes it easy to pause and resume, since the entire state is one index.

## Pitfalls

The `i = 0` guard is doing real work: without it the comparison reads before the start of the array. Using `<` instead of `≤` swaps equal values and loses stability. And the backward step must not be capped at the start of a sorted prefix — it stops on its own when the pair is in order.
