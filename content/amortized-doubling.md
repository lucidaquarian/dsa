# Amortised cost of a growing array

## Intuition

A single push into a growable array is usually one write; occasionally it is a copy of everything already stored. Quoting the worst case — O(*n*) — is true and useless: it suggests *n* pushes cost *n*², which they do not. Amortised analysis prices the sequence rather than the call.

**The aggregate method** adds the costs up. Starting from a store of one, the copies happen at sizes 1, 2, 4, 8, …: a geometric series, dominated by its last term, so all the copying comes to under 2*n*. With the *n* writes, *n* pushes cost under 3*n*.

**The accounting method** is the bank shown beneath the bars. Charge every push 3 whatever it costs. A cheap push spends 1 and banks 2, so when the store fills at size *k*, the *k*/2 pushes since the last resize have banked *k* between them — exactly the copy. The bank never goes negative, and that, not the average, is the proof: a charge never overdrawn is an upper bound on the real cost.

**The potential method** writes that bank as a function of the state: Φ = 2·length − capacity, which rises with every cheap push and empties at every resize.

Switch the growth to "add one" and watch the argument fail. Every push copies the whole store, and the total is the triangle 1 + 2 + … + *n*. No fixed charge covers that, and the bank goes negative to say so. Doubling is not a tuning choice; it is what makes the constant exist.

## Pseudocode

```text
push(v)
  cost ← 1
  if length = capacity
    capacity ← 2 × capacity
    cost ← cost + length          // copy the old store
  store[length] ← v; length ← length + 1
  bank ← bank + 3 − cost          // never allowed to go negative
```

## Complexity

O(1) amortised per push, O(*n*) for a single push, O(*n*) space. The amortised bound is the 3*n* total divided by *n*; the worst case is the largest copy.

## When to use

When a structure rebuilds itself rarely and in proportion to its size: growable arrays, and hash tables that rehash on load factor.

## Pitfalls

Growing by a constant instead of a factor. Shrinking at the same threshold you grow at, which makes a push–pop cycle resize every time. And quoting the amortised bound where one latency spike matters: a real-time system feels the copy, however cheap the average.
