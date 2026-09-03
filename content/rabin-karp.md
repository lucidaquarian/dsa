# Rabin-Karp (rolling hash)

## Intuition

Comparing the pattern against every text window character by character is slow. Rabin-Karp replaces most of those comparisons with one number: hash the pattern once, hash each window, and compare characters only when the hashes agree.

The rolling hash makes this cheap. A window's hash is its characters read as a base-B number modulo M. Sliding one place removes the leading character's contribution, multiplies by B and adds the new character, in constant time. Since different strings can share a hash, every hit is verified by direct comparison before it is reported.

On the canvas the window slides while the hash updates beside it. Hits light up and are either confirmed as matches or dismissed as collisions.

## Pseudocode

```text
procedure RABIN_KARP(text, p, B, M)
  high = B^(m-1) mod M
  hp = hash of p; ht = hash of text[0..m)
  for s = 0 to n - m do
    if hp == ht and text[s..s+m) == p then record match at s
    if s + m < n then
      ht = ((ht - text[s] * high) * B + text[s + m]) mod M
      if ht < 0 then ht = ht + M
  return matches
```

## Complexity

- The two initial hashes cost O(m), and each of the n - m + 1 shifts updates the hash in constant time.
- Best and average are O(n + m): with a good modulus, spurious hits are rare, so the O(m) verification is paid only at real matches.
- Worst is O(n·m) when every window collides with the pattern hash and forces a full comparison; a small modulus or adversarial text causes this.
- Space is O(1) beyond the output: three integers roll with the window.

## When to use

- Several patterns of the same length at once, with hashes looked up in a set.
- Plagiarism and duplicate detection across many windows and candidates.
- Use Knuth-Morris-Pratt when a guaranteed linear bound is required.
- Use the naive method for very short texts.

## Pitfalls

- Skipping verification on a hash hit reports false matches.
- Letting the hash go negative after subtracting the leading term; the `ht += M` correction is essential.
- Overflow when B times M exceeds the integer range; larger moduli than 101 need care.
- M = 101 makes collisions frequent on longer texts, pulling towards the worst case.
