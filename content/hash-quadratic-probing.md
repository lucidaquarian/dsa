# Open addressing: quadratic probing

## Intuition

Quadratic probing is open addressing with a different step pattern. Instead of trying slots `h, h+1, h+2, …`, it tries `h, h+1, h+4, h+9, …`, adding `i²` on the `i`th attempt. Keys with adjacent home slots diverge quickly, so the long runs of linear probing do not form.

Correctness depends on a low load factor. A quadratic sequence modulo `m` does not visit every slot, so an insert could fail while free slots exist. This implementation rehashes above 0.5 occupancy, and when a probe path finds neither the key nor an empty slot it reuses a tombstone or forces a rehash.

On the canvas, watch the jumps grow: one, four, nine slots from home. The table doubles earlier than with linear probing because the 0.5 threshold trips sooner.

## Pseudocode

```text
PROBE(key, i) = (key + i²) mod m

INSERT(key)
  for i in 0 .. m−1
    s ← PROBE(key, i)
    if slots[s] = key then return
    remember the first tombstone s as free
    if s is truly empty then PLACE(free or s, key); return
  if free exists then PLACE(free, key) else REHASH(); INSERT(key)

PLACE(s, key): store key; if size > 0.5 m then REHASH()
SEARCH(key): follow PROBE until key or a truly empty slot
DELETE(key): SEARCH, then mark the slot as a tombstone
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

## Pitfalls

- With a non-prime `m`, `i² mod m` revisits few slots and an insert can miss a gap that exists.
- Doubling a prime `m` gives a composite size, weakening the guarantee after the first rehash.
- Tombstones occupy probe positions until the next rehash.
