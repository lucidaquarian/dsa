# Bloom filter

## Intuition

A set that never stores its members. It keeps `m` bits, all zero, and `k` hash functions. Adding an item turns on the `k` bits its hashes point at; asking about an item reads those same `k` bits.

The asymmetry is the whole idea. If any of the `k` bits is zero, the item was certainly never added — adding it would have set that bit, and no bit is ever cleared. So a "no" is final. If all `k` bits are one, the honest answer is "maybe": those bits could have been set by the item, or by several different items between them. That is a false positive, and it is the price of storing no keys.

Because bits are only ever set, a member always answers "maybe": there are no false negatives. That is why a filter works as a cheap front door to an expensive lookup — everything it rejects can be skipped, and everything it accepts is checked properly.

## Pseudocode

```text
add(x)
  for i in 0 .. k-1
    bits[h_i(x)] = 1

mayContain(x)
  for i in 0 .. k-1
    if bits[h_i(x)] == 0
      return false                 // certain
  return true                      // maybe
```

## Complexity

Every operation hashes `k` times and touches `k` bits, so both are O(k) — independent of how many items are stored. Space is `m` bits total, not `O(n)` keys. After `n` items about `m(1 - (1 - 1/m)^{kn})` bits are set, and a stranger passes all `k` tests with roughly that fraction raised to the `k`. Minimising it gives `k = (m/n) ln 2`, at which the false-positive rate is about `0.6185^{m/n}`.

## When to use

In front of a costly lookup — a disk read, a network round trip, a cache miss — where a wrong "maybe" only costs the check you would have done anyway, and a wrong "no" would be fatal.

## Pitfalls

Deletion is not possible: clearing bits would break other members and create false negatives. Sizing by item count alone ignores `k`; too many hash functions fill the array faster than they discriminate. And a filter that has grown far past its planned `n` answers "maybe" to almost everything, which is technically correct and completely useless.
