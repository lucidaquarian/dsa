# Boyer-Moore majority vote

## Intuition

Does some value occupy more than half the array? A hash map of counts answers it in one pass but needs O(n) space. Boyer-Moore answers it with two variables.

Think of it as pairing off. Take any two values that differ and delete both. A value holding a strict majority cannot be wiped out by this: even if every one of its occurrences is paired against a different value, there are more of them than there are others, so at least one survives.

The algorithm does that pairing with a candidate and a counter. When the counter hits zero the current value becomes the candidate with a count of one. A matching value raises the count; a differing one lowers it, which is the pairing-off, done lazily. Whatever is left standing at the end is the only value that *could* hold a majority.

Could, not does. If no majority exists the counter still leaves something behind — an arbitrary survivor of the cancelling. So a second pass counts that candidate honestly and rejects it unless it really passes half. Skipping the second pass is the classic misuse of this algorithm.

## Pseudocode

```text
procedure MAJORITY(a)
  count ← 0
  for each v in a                       // pass one: pair off and cancel
    if count = 0 then candidate ← v; count ← 1
    else if v = candidate then count ← count + 1
    else count ← count − 1
  seen ← 0                              // pass two: the vote only proposes
  for each v in a
    if v = candidate then seen ← seen + 1
  if 2 × seen > length(a) then return candidate else return none
```

## Complexity

Two passes, so O(n) time, and two variables, so O(1) space. That constant space is the whole reason to prefer it over counting with a map.

## When to use

Streaming or memory-bound settings where a tally per value will not fit: a majority element over a huge log, or a consensus check over replicas. The generalisation to values appearing more than n/k times keeps k − 1 counters.

## Pitfalls

Trusting the candidate without the verification pass reports nonsense on arrays with no majority. "More than half" is strict: exactly half does not count. The vote gives no information about second place.
