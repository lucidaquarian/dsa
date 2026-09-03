# Balanced brackets

## Intuition

A bracket string is balanced when every opener has a matching closer of the same kind and pairs nest properly: `([]{})` is balanced, `([)]` and `((` are not. The difficulty is that a closer must match the most recently opened bracket that is still unclosed.

"Most recent still open" is exactly what a stack provides. Scanning left to right, every opener is pushed. Every closer must match the opener on top, which is popped; a mismatch, or a closer arriving at an empty stack, means unbalanced. After the scan the stack must be empty, otherwise some opener was never closed. Non-bracket characters are ignored.

On the canvas, watch the stack grow with each opener and shrink with each closer. Failure shows as a closer meeting the wrong opener, a closer meeting an empty stack, or leftover openers at the end.

## Pseudocode

```text
procedure IS-BALANCED(s)
  stack ← empty
  pairs ← { ')' → '(', ']' → '[', '}' → '{' }
  for each ch in s
    if ch is an opener then push ch
    else if ch is a closer
      if stack is empty or pop() ≠ pairs[ch]
        return false
  return stack is empty
```

## Complexity

Each character is examined once with at most one O(1) push or pop, so the scan is O(n). Early `false` returns can stop sooner but a balanced string always needs the full pass, so best, average, and worst are all O(n). Space is O(n) in the worst case, reached by a run of openers such as `((((`, since each sits on the stack until a closer arrives.

## When to use

- Validating syntax in parsers, linters, and editors before deeper processing.
- Any nesting check where different opener kinds must match their own closers, such as tag matching.
- As a warm-up for stack-based parsing: expression evaluation and shunting-yard follow the same shape.
- Reach for a simple counter when there is only one bracket type.

## Pitfalls

- Returning `true` when the loop ends without checking the stack is empty accepts `(()`.
- Popping without the empty check misbehaves on a leading closer such as `)`.
- Counting openers and closers instead of using a stack accepts `([)]`, which the canvas shows as a mismatched pop.
- Treating non-bracket characters as errors rejects ordinary source text; the code skips them.
