# Dynamic array: growth by doubling

## Intuition

An array in memory has a fixed size, yet lists that grow are everywhere. The trick is a backing store with room to spare, plus a length saying how much of it is in use. Pushing a value writes into the next free slot and bumps the length — one step, nothing else.

Eventually the store fills. Then a bigger one is allocated and everything is copied across, which costs one move per value held. The interesting question is how much bigger.

Growing by a fixed amount is the tempting answer and the wrong one. Add ten slots each time and n pushes trigger n/10 copies of an ever-longer array, which adds up to about n²/20 moves — quadratic, for a list you only appended to.

Doubling fixes it. Each resize copies as many values as *all the previous resizes put together*, plus one. So the copies for n pushes total less than 2n however large n gets, and the average push stays constant even though individual pushes are not. That is what amortised means here: not "usually fast", but "the expensive steps are rare enough, and get rarer fast enough, to pay for themselves".

## Pseudocode

```text
procedure PUSH(v)
  if length = capacity then
    capacity ← capacity × 2                 // double, never add a constant
    bigger ← new array of size capacity
    for i ← 0 to length − 1                 // the expensive part, and it is rare
      bigger[i] ← store[i]
    store ← bigger
  store[length] ← v
  length ← length + 1
```

## Complexity

A push is O(1) most of the time and O(n) when it resizes. Over n pushes the copies total under 2n, so the amortised cost per push is O(1). Space is O(n), with up to half the store empty just after a doubling.

## When to use

Essentially always, for a sequence you append to: this is what `vector`, `ArrayList`, Python's `list` and JavaScript's arrays do underneath. Reserving the capacity up front avoids the resizes entirely when the final size is known.

## Pitfalls

Shrinking at the same threshold you grow at causes thrashing — a push and a pop at the boundary copy the whole array each time; halve only at a quarter full. A single push can stall for O(n), so hard real-time code reserves instead. And any pointer into the old store dangles the moment it is replaced.
