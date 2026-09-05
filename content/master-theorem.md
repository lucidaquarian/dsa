# Recurrences and the master theorem

## Intuition

A divide-and-conquer algorithm does not have a running time you can read off the code. It has a *recurrence*: T(*n*) = *a*·T(*n*/*b*) + f(*n*) — split into *a* pieces, each *b* times smaller, and pay f(*n*) to split and recombine. Merge sort is 2T(*n*/2) + *n*. Binary search is T(*n*/2) + 1.

Draw the recursion out as a tree and the recurrence becomes arithmetic. Level *d* holds *a*^*d* calls, each of size *n*/*b*^*d*, so it costs *a*^*d*·f(*n*/*b*^*d*). Sum the levels and you have the answer. There is nothing else to the method.

What makes it a *theorem* rather than a calculation is that the sum almost always has one of three shapes, decided by a single comparison. The bottom level holds *n*^(log_b *a*) leaves — that count is fixed by the branching alone. Put f(*n*) beside it:

**f smaller** (case 1): the levels grow going down, geometrically, and the leaves pay for everything. T(*n*) = Θ(*n*^log_b *a*).

**f the same size** (case 2): every level costs about the same, and there are log_b *n* of them. T(*n*) = Θ(*n*^log_b *a* · log *n*). Merge sort lives here; the log is the *depth*, not anything about comparing.

**f bigger** (case 3): the levels shrink going down and the root pays for everything. T(*n*) = Θ(f(*n*)).

Watch the level totals in the panel. For 2T(*n*/2) + *n* they are all 8 at *n* = 8 — flat, so case 2. Switch to + 1 and they double downwards; switch to + *n*² and they halve. The case is that pattern, and the page works it out by measuring rather than looking it up.

## Pseudocode

```text
T(n) = a·T(n/b) + f(n)
critical ← n^(log_b a)          // the leaf count
if f(n) grows slower  → Θ(critical)
if f(n) matches       → Θ(critical · log n)
if f(n) grows faster  → Θ(f(n))
```

## Complexity

The page itself builds one node per call: O(*n*) time and space in the tree it draws. The bounds it *derives* are the three cases above.

## When to use

Any recurrence of that shape. Reach for the recursion tree when it does not fit — an uneven split, or f that is not a simple power.

## Pitfalls

Case 3 also needs a regularity condition, which every natural f satisfies but a contrived one does not. And the gap between cases: *n*^log_b *a* · log *n* against *n*^log_b *a* is not "slower", so the theorem says nothing there.
