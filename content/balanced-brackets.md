# Balanced brackets

## Intuition

A bracket string is balanced when every opener has a closer of the same kind and pairs nest properly: `([]{})` is balanced, `([)]` and `((` are not. A closer must match the most recently opened bracket that is still unclosed.

"Most recent still open" is exactly what a stack provides. Every opener is pushed. Every closer must match the opener on top, which is popped; a mismatch, or a closer at an empty stack, means unbalanced. After the scan the stack must be empty. Other characters are ignored.

On the canvas, watch the stack grow with each opener and shrink with each closer; failure shows as a wrong or missing opener on top, or leftover openers at the end.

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

Each character is examined once with at most one O(1) push or pop, so the scan is O(n). A balanced string, the interesting case, needs the full pass, so best, average, and worst are all O(n); only an early mismatch, such as a leading closer, returns sooner. Space is O(n) in the worst case, a run of openers such as `((((`, since each sits on the stack until a closer arrives.

## When to use

- Validating syntax in parsers, linters, and editors.
- Any nesting check with several kinds of opener.
- As a warm-up for stack-based parsing.
- Reach for a simple counter when there is only one bracket type.

## Pitfalls

- Returning `true` when the loop ends without checking the stack is empty accepts `(()`.
- In languages where popping an empty stack throws, the empty check is essential; here `pop()` yields `undefined`, which never matches an opener, so the guard only makes the intent explicit.
- Counting brackets instead of using a stack accepts `([)]`.
