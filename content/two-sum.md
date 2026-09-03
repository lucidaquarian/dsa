# Two-sum with a hash map

## Intuition

Given an array and a target, two-sum asks for two indices whose values add to the target. Brute force tests every pair. The hash map turns the problem around: for each element the partner it needs is fixed, `target − nums[i]`, so the question becomes whether that partner has already been seen.

Storing each value with its index as it is visited makes a single pass sufficient. At `nums[i]` the loop looks up the complement before inserting the current value. A hit completes the pair, with the earlier index reported first, and inserting after the lookup means an element never pairs with itself.

On the canvas, watch the map grow one entry per step and each new element's complement probe against it. When a probe hits, the two highlighted positions are the answer. Reaching the end without a hit returns null.

## Pseudocode

```text
function TWO-SUM(nums, target)
  seen ← empty map from value to index
  for i in 0 .. length(nums) − 1
    need ← target − nums[i]
    if need in seen then return (seen[need], i)
    seen[nums[i]] ← i
  return null
```

## Complexity

- Each iteration does one expected `O(1)` lookup and one insertion, so `n` iterations cost `O(n)` on average.
- The best case is `O(1)`: if the second element completes a pair with the first, the loop returns after two steps.
- The worst case is `O(n)` when no pair exists or the pair involves the last element.
- Space is `O(n)` because the map can hold every element before a match appears.

## When to use

- Finding a pair with a given sum in an unsorted array in one pass.
- When original indices must be reported, so sorting is not an option.
- Prefer the two-pointer method on an already-sorted array; it needs `O(1)` extra space.
- Store counts instead of one index to count all pairs.

## Pitfalls

- Inserting before the lookup lets an element pair with itself when `2 × nums[i] = target`.
- Duplicate values overwrite the stored index; only the latest survives.
- A `null` result must be handled; the function does not throw.
- Expected `O(1)` map operations rely on a good hash; adversarial inputs can degrade them.
