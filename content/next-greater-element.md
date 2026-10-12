# Next greater element

## Intuition

For each value, find the first larger value to its right. Comparing every pair answers it in O(n²), and nearly all that work is wasted.

The waste has a shape. If the value before this one is smaller, it can never be the answer for anything further along: whatever comes next meets the newer, larger value first. It is finished as a candidate the moment something bigger appears.

So keep only the values still waiting for something bigger. Those survivors never increase from the bottom up: anything strictly smaller is settled on the spot, while equal values both stay. That ordering is a consequence, not something imposed, and it is what makes the structure a *monotonic* stack.

Each new value then pops everything smaller than itself off the stack — it is the answer for every one of them — and takes its place on top. Whatever is left at the end never met anything larger.

The cost needs care. A single step can pop many values, so no step is O(1). But each index is pushed once and popped at most once, so the pops total at most n. The pass is O(n) amortised, in the same sense as the two-stacks queue: an expensive step was paid for by cheap ones earlier.

## Pseudocode

```text
procedure NEXT_GREATER(a)
  answer ← array of −1
  stack ← empty                          // indices, values never increasing upwards
  for i in 0 … n−1
    while stack not empty and a[stack.top] < a[i]
      answer[stack.pop()] ← a[i]         // a[i] is the first larger value to its right
    stack.push(i)
  return answer                          // anything left never found one
```

## Complexity

O(n) time: n pushes and at most n pops, however long an individual `while` runs. O(n) space for the stack, which in the worst case — a strictly decreasing input — holds every index at once.

## When to use

Wherever "the next thing bigger than this" is asked of every element: stock spans, daily temperatures, rainwater trapping, and as the basis of the largest-rectangle problem. Flipping the comparison gives next-smaller.

## Pitfalls

Storing values rather than indices loses the positions, which most variants need. Using `≤` instead of `<` settles equal values against each other, which is wrong when "greater" means strictly greater. And the elements left on the stack at the end are not a failure case to handle separately — they are the answer for every value that never met anything larger.
