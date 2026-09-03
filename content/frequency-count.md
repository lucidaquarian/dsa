# Word frequencies with a hash map

## Intuition

Counting how often each word appears in a list is the archetypal hash-map job. Without a map, each word would be compared against every other, or the list sorted first. With a map, each word is a key and its count is the value, and the whole job is one pass.

The map gives constant-time access to a word's running total. For every word, read the current count, defaulting to zero if the word is new, add one, and store it back. There is no search and no second pass.

On the canvas, watch each word either create a new entry with count one or bump an existing entry. Entries grow only when a new distinct word appears, so on repetitive text the map stops growing early while the counts keep climbing.

## Pseudocode

```text
function FREQUENCIES(words)
  count ← empty map from word to integer
  for each word w in words
    count[w] ← (count[w] if present else 0) + 1
  return count
```

## Complexity

- Each of `n` words costs one expected `O(1)` lookup and one `O(1)` store, so the pass is `O(n)` in the best, average and worst case.
- Best and worst coincide because every word is visited once; there is no early exit.
- Hashing a word costs time proportional to its length, so the bound assumes bounded word length.
- Space is `O(k)` for `k` distinct words, far below `n` on repetitive input and equal to `n` when every word is unique.

## When to use

- Any histogram over unordered input: word, character or vote counts.
- A building block for finding the most common item or detecting duplicates.
- Prefer an array indexed by value when keys are small integers or single characters.
- Prefer sort-then-count-runs when output must be ordered by key and memory is tight.

## Pitfalls

- `count.get(w)` returns undefined for a new word; the `?? 0` default prevents NaN counts.
- Words compare exactly, so case, punctuation or trailing whitespace create separate keys.
- The map iterates in insertion order, not frequency order; ranking is a separate step.
- Many distinct keys push `O(k)` memory towards `O(n)`, which may not fit for large streams.
