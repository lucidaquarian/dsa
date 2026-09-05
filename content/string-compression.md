# In-place string compression

## Intuition

This is run-length encoding rewritten so the result fits back into the array it came from. Two changes make that possible.

First, the character comes before the count: "aabcccccaaa" becomes "a2bc5a3". Second, and this is the important one, a run of one gets no count at all — a lone "b" is written as "b", not "b1".

That second rule is what makes it work. Under plain run-length encoding a run of one costs two characters, so the output can be longer than the input and writing it back would run off the end. Dropping the count for single runs means a run of length k takes at most k characters: one becomes one, two becomes two, anything longer shrinks. The output can never grow, which is precisely the condition for writing in place.

Two pointers do the work: `read` scans ahead to find where each run ends, `write` marks where the next output character goes. Because k input characters produce at most k output ones, `write` never catches `read`, so writing is always into space already consumed. That invariant is the safety argument, and worth checking rather than assuming.

The function returns the new length rather than a new string. Everything past it is stale: the old text, still sitting where it was, which the caller is told to ignore.

## Pseudocode

```text
procedure COMPRESS(chars)
  write ← 0; read ← 0
  while read < |chars|
    c ← chars[read]
    run ← 0
    while read < |chars| and chars[read] = c
      read ← read + 1; run ← run + 1
    chars[write] ← c; write ← write + 1        // the character always
    if run > 1
      for each digit of run
        chars[write] ← digit; write ← write + 1  // the count only if it repeats
  return write
```

## Complexity

O(n) time and **O(1)** extra space — the distinguishing property. Every character is read once and written at most once.

## When to use

Memory-constrained settings where the buffer cannot be duplicated, and as a demonstration of a read pointer running ahead of a write pointer — the shape behind in-place filtering and deduplication generally.

## Pitfalls

A run of ten or more contributes several digits, so counting two characters per run is wrong. The result is a prefix: using the array's length rather than the returned one silently includes stale text. And it all depends on the output never growing — writing "b1" instead of "b" breaks the in-place property immediately.
