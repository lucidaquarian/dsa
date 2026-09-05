# All subsets

## Intuition

Every subset of a list is one answer to a series of independent yes-or-no questions: is the first value in? the second? and so on. Asking them one at a time gives a binary tree — left branch takes the value, right branch leaves it — whose leaves are the 2ⁿ subsets, each reached by exactly one path.

That is worth saying precisely, because it is what makes the enumeration correct without any duplicate check. Two different paths differ in at least one decision, so the subsets they produce differ in at least one value. Nothing is ever produced twice, and nothing is ever rejected: there is no such thing as an invalid combination of yes and no answers.

That makes subsets the simplest member of the backtracking family, and the one that shows what the family *is* with the pruning stripped away: a decision, a recursive call, and the undoing of that decision on the way back out.

The counting falls out of the shape. Each level doubles the live paths, so n levels give 2ⁿ leaves, and the internal calls — one per partial decision — bring the total to 2ⁿ⁺¹ − 1.

The same tree read as bits is the standard iterative version: count from 0 to 2ⁿ − 1 and let each bit say whether a value is in. Same subsets, different order, no recursion.

## Pseudocode

```text
procedure GO(i, chosen)
  if i = n
    emit chosen                          // every value decided
    return
  chosen.push(values[i])
  GO(i + 1, chosen)                      // values[i] is in
  chosen.pop()
  GO(i + 1, chosen)                      // values[i] is out
```

## Complexity

O(2ⁿ) time — there is no way round it, since that is the size of the answer. O(n) extra space for the call stack and the subset being built, though writing every subset out costs O(n·2ⁿ) in total.

## When to use

When the answer genuinely needs every subset: brute-force search over small sets, generating test cases, or as the outer loop of a bitmask dynamic program. Beyond about twenty values, 2ⁿ stops being something to enumerate at all.

## Pitfalls

Forgetting the pop leaves values from the taken branch in the subset the untaken branch builds. Emitting a reference to the working array rather than a copy gives a list of identical subsets, all of them empty at the end. And with duplicate values in the input, distinct paths can produce equal subsets — which needs sorting and skipping, not the plain walk above.
