# Shell sort

## Intuition

Insertion sort is excellent on nearly sorted data and poor on everything else, for the same reason both times: it moves values one place at a time. A value belonging at the front but sitting at the back is carried the whole way, one swap per step.

Shell sort attacks that directly. Before running insertion sort properly, run it on values a wide gap apart — treating the array as interleaved lists, each sorted independently. One move now covers ground. Then narrow the gap and repeat. When the gap reaches 1 the pass is ordinary insertion sort, on an array where nothing is far from home — exactly the case it handles best.

The remarkable part is that earlier passes are not wasted by later ones. An array sorted at gap *k* stays sorted at gap *k* after being sorted at any smaller gap. Each pass therefore keeps everything the passes before it achieved, and the work accumulates.

The gap sequence decides performance, and choosing it is genuinely unsettled. Halving — Shell's original suggestion, used here — is simple and gives O(n²) at worst. Hibbard's reaches O(n^1.5), Sedgewick's about O(n^1.33). None is known to be optimal, making this one of the few everyday algorithms whose complexity is still open.

## Pseudocode

```text
procedure SHELL-SORT(a)
  n ← length(a)
  gap ← ⌊n ÷ 2⌋
  while gap > 0
    for i ← gap to n − 1                    // insertion sort, stepping by gap
      v ← a[i]; j ← i
      while j ≥ gap and a[j − gap] > v
        a[j] ← a[j − gap]                   // shift a whole gap at a time
        j ← j − gap
      a[j] ← v
    gap ← ⌊gap ÷ 2⌋
```

## Complexity

Depends entirely on the gap sequence: O(n²) worst case for halving, O(n^1.5) for Hibbard, around O(n^1.25) typical. O(1) space. Not stable — a wide-gap move can carry a value past an equal one.

## When to use

Embedded and memory-constrained code, where its tiny footprint and lack of recursion matter and n is moderate. It is also the answer when you want better than quadratic without implementing merge or quick sort.

## Pitfalls

The inner loop must step by `gap`, not 1 — an easy slip that turns it back into insertion sort with extra passes. A gap sequence containing only powers of two is poor, since values at odd and even positions never meet until the final pass. And it is not stable.
