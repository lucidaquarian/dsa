# Hash function: polynomial string hash

## Intuition

Strings cannot be taken modulo `m` directly, so a string hash first turns the characters into a number. The polynomial hash treats the string as digits of a number in base `p`: the first character is most significant, and each later character shifts everything one base-`p` place. Reducing modulo `m` at every step keeps the value small.

Horner's rule makes this cheap. Rather than computing powers of `p`, the loop maintains `h = h × p + code` and reduces modulo `m` each time, so the hash costs one multiply and one add per character and never overflows.

On the canvas, watch `h` grow character by character, then watch the word drop into bucket `h`. Anagrams land in different buckets because position matters; words differing only in their last letter land near each other when `p` is small.

## Pseudocode

```text
function POLY-HASH(s, p, m)
  h ← 0
  for each character ch in s
    h ← (h × p + code(ch)) mod m
  return h

function BUILD(words, p, m)
  table ← m empty lists
  for each word w in words
    append w to table[POLY-HASH(w, p, m)]
  return table
```

## Complexity

- Each character costs a multiply, an add and a modulo, so hashing a string of length `L` is `O(L)`; there is no early exit.
- Best, average and worst coincide because the loop always reads the whole string.
- Building the table costs the sum of the word lengths plus one append per word.
- Space is `O(m)` for the bucket array; the words live in the chains.

## When to use

- Hashing text keys into a chaining or open-addressing table.
- Rolling hashes such as Rabin-Karp, where a sliding window updates in `O(1)`.
- Prefer a dedicated hash such as FNV or Murmur in production.
- Avoid it where an adversary can choose keys; collisions are easy to construct.

## Pitfalls

- A `p` smaller than the alphabet size lets different strings collide before the modulo.
- `p` and `m` sharing a factor wastes buckets and clusters similar words.
- Omitting the modulo inside the loop overflows on long strings.
- `charCodeAt(0)` reads UTF-16 code units, so characters outside the basic plane hash as two units.
