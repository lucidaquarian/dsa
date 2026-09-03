# Separate chaining

## Intuition

A chained hash table resolves collisions by letting each bucket hold a list. Inserting hashes the key to a bucket and appends it to that chain; searching scans the chain; deleting splices the key out. The table never fills, because a chain can grow without bound.

What keeps it fast is the load factor `α = n / m`, the average chain length. This implementation rehashes when `α` exceeds 0.75, doubling the bucket count and reinserting every key, which pulls the average chain back under half an entry.

On the canvas, watch keys append to chain ends and a search walk one chain head to tail. When an insert tips `α` past 0.75, the table is rebuilt and the keys scatter into twice as many buckets in a new order.

## Pseudocode

```text
INSERT(key)
  chain ← buckets[key mod m]
  if key in chain then return
  append key to chain; size ← size + 1
  if size / m > 0.75 then REHASH()

SEARCH(key): return key in buckets[key mod m]
DELETE(key): remove key from its chain; size ← size − 1

REHASH()
  old ← all keys; buckets ← 2m empty lists; size ← 0
  for each key in old: INSERT(key)
```

## Complexity

- Hashing is constant, so a hit at the head of a chain or an insert into an empty bucket is `O(1)`.
- Each operation scans an expected `α` entries, giving `O(1 + α)`; the rehash rule keeps `α ≤ 0.75`, so this stays constant.
- If every key hashes to one bucket, that chain holds all `n` keys and costs `O(n)`.
- Space is `O(n + m)`: `m` bucket heads plus one node per key. A rehash costs `O(n + m)` but is amortised over the inserts that triggered it.

## When to use

- General-purpose sets and maps with frequent deletion, since removal needs no tombstones.
- When the key count is unknown in advance.
- Prefer open addressing for cache-sensitive, deletion-light workloads.
- Prefer a balanced tree when ordered iteration is needed.

## Pitfalls

- Skipping the rehash lets `α` grow without bound and turns the table into a linked list.
- The `includes` check makes duplicate-heavy inserts pay a full chain scan each time.
- Doubling `m` with `key mod m` means a power-of-two table uses only the low bits.
- Rehash reinserts via `insert`; doubling guarantees it does not recurse.
