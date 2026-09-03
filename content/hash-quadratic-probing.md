# Open addressing: quadratic probing

## Intuition

Quadratic probing is open addressing with a different step pattern. Instead of trying slots `h, h+1, h+2, …`, it tries `h, h+1, h+4, h+9, …`, adding `i²` on the `i`th attempt. Keys sharing a home slot still follow the same path, but keys with merely adjacent homes diverge quickly, so the long runs of linear probing do not form.

Correctness depends on a low load factor. A quadratic sequence modulo `m` does not visit every slot, so an insert could fail while free slots exist. This implementation rehashes above 0.5 occupancy, and when a probe path finds neither the key nor an empty slot it reuses a tombstone or forces a rehash.

On the canvas, watch the jumps grow: one, four, nine slots from home. Occupied slots stay scattered rather than clumping, and the table doubles earlier than with linear probing because the 0.5 threshold trips sooner.

## Pseudocode

```text
PROBE(key, i) = (key + i²) mod m

INSERT(key)
  free ← none
  for i in 0 .. m−1
    s ← PROBE(key, i)
    if slots[s] = key then return
    if deleted[s] and free = none then free ← s
    if slots[s] empty and not deleted[s] then PLACE(free or s, key); return
  if free ≠ none then PLACE(free, key) else REHASH(); INSERT(key)

PLACE(s, key): store key at s; size ← size + 1; if size > 0.5 m then REHASH()
SEARCH(key): follow PROBE until key found or a true empty slot
DELETE(key): find as in SEARCH, then mark the slot as a tombstone
```

## Complexity

- A hit at the home slot is `O(1)`.
- With load factor `α` the expected probe count is `O(1/(1−α))`; holding `α ≤ 0.5` keeps this around two.
- If the sequence cycles through few slots, a probe can visit up to `m` positions, so the worst case is `O(n)`.
- Space is `O(m)`: the slot array plus a parallel tombstone array.

## When to use

- When linear probing shows primary clustering but a second hash is unwanted.
- Read-heavy tables with a prime `m` and load kept under one half.
- Prefer double hashing when keys sharing a home slot, and so a whole path, become a problem.
- Prefer chaining when `α` cannot be kept low.

## Pitfalls

- With a non-prime `m`, `i² mod m` revisits few slots and an insert can miss a gap that exists.
- Doubling a prime `m` gives a composite size, weakening the guarantee after the first rehash.
- Tombstones occupy probe positions until the next rehash.
- The loop bound of `m` attempts is what prevents runaway probing.
