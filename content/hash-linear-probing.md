# Open addressing: linear probing

## Intuition

Open addressing stores every key directly in the slot array with no chains. When the home slot `key mod m` is taken, linear probing steps to the next slot, wrapping round, until it finds an empty one. Searching follows the same path and stops at the first truly empty slot.

Deletion needs tombstones. Emptying a slot outright would break every probe path through it, so deletion marks the slot as deleted. Searches step over tombstones; inserts remember the first tombstone met and reuse it if the key is absent. Above 0.7 occupancy the table doubles and reinserts only live keys, clearing the tombstones.

On the canvas, watch a colliding key slide right until it finds a gap, and watch neighbouring runs merge into one block. That is primary clustering: every key landing in the block extends it, and every later probe through it slows.

## Pseudocode

```text
PROBE(key, i) = (key + i) mod m

INSERT(key)
  free ← none
  for i in 0 .. m−1
    s ← PROBE(key, i)
    if slots[s] = key then return
    if deleted[s] and free = none then free ← s
    if slots[s] empty and not deleted[s] then PLACE(free or s, key); return
  if free ≠ none then PLACE(free, key) else REHASH(); INSERT(key)

PLACE(s, key): store key at s; size ← size + 1; if size > 0.7 m then REHASH()
SEARCH(key): follow PROBE until key found or a true empty slot
DELETE(key): find as in SEARCH, then mark the slot as a tombstone
```

## Complexity

- A key found or placed at its home slot costs one hash and one comparison, `O(1)`.
- With load factor `α` the expected probes for a miss are `O(1/(1−α))`; capping `α` at 0.7 bounds this near three.
- One cluster spanning the table forces up to `n` probes, the `O(n)` worst case.
- Space is `O(m)` for the slot array plus the parallel tombstone array; no per-key nodes.

## When to use

- Small keys and read-heavy workloads where cache locality matters.
- Memory-constrained tables, since there are no chain pointers.
- Prefer quadratic or double hashing when clustering appears.
- Prefer chaining when deletions are frequent.

## Pitfalls

- Tombstones count as occupied, so a mostly deleted table probes slowly until a rehash.
- Forgetting to stop at a true empty slot makes a miss scan the whole table.
- Reusing a tombstone before scanning to an empty slot would create duplicates.
- Load factors above 0.7 make `1/(1−α)` blow up quickly.
