# Stack from two queues

## Intuition

The mirror image of building a queue from two stacks, and instructive precisely because it comes out worse.

A queue hands back its oldest value; a stack wants its newest. The wanted value is therefore at the wrong end, behind everything else, and a queue offers no way past its front. The only move is to take values off the front and put them elsewhere until the wanted one is exposed.

With two queues: push by joining the back of the main queue, which is free. To pop, move all but the last value across to the spare, dequeue the one left — the newest — then swap the queues' roles. No values are copied to swap; only the names change.

Here is the comparison. In the two-stacks queue a value moves at most once *ever*, so the expensive step is paid for by the cheap ones after it and the cost amortises to O(1). Nothing of the kind happens here. A value shuffled for one pop is shuffled again for the next. Having paid once buys nothing, and every pop is O(n) — not on average, every time.

That asymmetry is the lesson. Two structures that look like duals are not interchangeable, and "expensive sometimes" and "expensive always" are different claims: the first hides behind an average, the second cannot.

## Pseudocode

```text
push(v)
  main.enqueue(v)                        // O(1)

pop()
  while main.size > 1
    spare.enqueue(main.dequeue())        // everything but the last
  v ← main.dequeue()                     // the newest value
  swap(main, spare)
  return v
```

## Complexity

Push is O(1). Pop is O(n), worst case and average alike, with no amortisation available. Space is O(n). The variant making pop O(1) by shuffling during push moves the same cost rather than removing it.

## When to use

Essentially never in practice; a real stack is available in every language that gives you a queue. Learn it as the counterexample to the two-stacks queue, and as an exercise in noticing when a cost does and does not amortise.

## Pitfalls

Moving all the values rather than all but one leaves nothing to return. Forgetting the swap strands everything in the spare queue. And the tempting summary "the same trick reversed" is wrong where it matters: the shape is symmetric, the cost is not.
