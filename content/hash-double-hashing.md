# Open addressing: double hashing

## Intuition

Double hashing is open addressing where the probe step depends on the key. The home slot is `key mod m`, and the `i`th probe adds `i × step` with `step = 1 + (key mod (m − 1))`. Two keys colliding at the same home almost always have different steps, so their paths separate at once.

A key-dependent step defeats both kinds of clustering: the merging runs of linear probing and the shared paths of quadratic probing. The sequence approximates a random permutation of the slots. The step is always between 1 and `m − 1`, never zero, and when `m` is prime the sequence visits every slot.

On the canvas, watch two keys collide at one slot and hop away by different strides. Occupied slots stay evenly spread as the table fills towards the 0.7 rehash threshold.

## Pseudocode

```text
PROBE(key, i) = (key + i × (1 + key mod (m − 1))) mod m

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

- A home-slot hit costs two modulo operations and one comparison, `O(1)`.
- Under uniform hashing the expected probes for a miss are `O(1/(1−α))`; with `α ≤ 0.7` that is roughly three.
- If the step shares a factor with `m`, the sequence cycles over a subset and the loop can run `m` times, so the worst case is `O(n)`.
- Space is `O(m)` for the slot array plus tombstone flags, with no per-key allocation.

## When to use

- Open-addressing tables that must run at higher load than quadratic probing allows.
- When probe distribution matters and a second modulo per probe is affordable.
- Prefer linear probing when sequential memory access dominates and `α` is low.
- Prefer chaining for deletion-heavy workloads.

## Pitfalls

- `m` should be prime; after doubling it is even, and some steps cycle through half the slots.
- Deriving both hashes from the same `key mod` makes them correlated; a real second hash uses different bits.
- Tombstones lengthen every probe path until a rehash clears them.
- Cache behaviour is worse than linear probing because consecutive probes are far apart.
