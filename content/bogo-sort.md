# Bogo sort

## Intuition

Shuffle the array. Check whether it is sorted. If not, shuffle again. That is the entire algorithm, and it is worth a page for what it makes concrete rather than for anything it does.

There are n! ways to arrange n values and exactly one of them is sorted, so each shuffle is a lottery ticket with one winner. The expected number of shuffles is therefore n!, and the expected number of comparisons is about n × n!. For five values that is a few hundred operations. For ten it is over thirty million. For twenty it is more operations than there have been seconds since the universe began.

That progression is the point. Quadratic feels slow when you watch bubble sort crawl through a hundred values; factorial is not slow, it is a different category of thing. The step from n² to n! is not a matter of waiting longer or buying a faster machine.

It is also a genuine algorithm in one narrow technical sense: it terminates with probability 1. Every shuffle is independent, so the chance of never hitting the sorted arrangement is zero in the limit. There is no upper bound on how long it takes — only a certainty that it eventually stops, which is a much weaker promise than it sounds.

The page caps the shuffles, because the alternative is a page that never finishes.

## Pseudocode

```text
procedure BOGO-SORT(a)
  while not SORTED(a)
    SHUFFLE(a)                              // that is the whole algorithm
  return a

procedure SORTED(a)
  for i ← 1 to length(a) − 1
    if a[i − 1] > a[i] then return false    // one pass to check
  return true
```

## Complexity

O(n) in the best case — already sorted, checked once, done. O(n · n!) expected. Unbounded in the worst case: there is no number of shuffles that guarantees success. O(1) space, which is the only respectable thing about it.

## When to use

Never. Its use is as a reference point: it is the algorithm you compare against when explaining why a factorial or exponential solution is not merely slow but unusable, which comes up in earnest with the travelling salesman and with brute-force subset search.

## Pitfalls

The deterministic variant — try every permutation in order — is bounded at n! but no more practical. Checking whether the array is sorted costs a full pass, so a version that shuffles without checking spins forever. And the running time has no useful average: the variance dwarfs the mean.
