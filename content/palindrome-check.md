# Palindrome check

## Intuition

The definition suggests the implementation: reverse the text and see whether it matches. That works, and it builds a whole second copy of the string to do it.

Two pointers need no copy. Start one at each end and walk inwards. If the characters agree, everything outside them is settled; if they disagree, the answer is no and nothing further needs looking at. The pointers meet after reading each character at most once, and the only memory is the two indices.

The early exit is the real difference. Reversing always costs the full length; two pointers can settle a thousand-character text in a single comparison when the first and last characters disagree.

Most of the fiddliness is in what counts. "Was it a car or a cat I saw" is a palindrome once spaces, punctuation and capitals are set aside, so each pointer skips what is not a letter or digit and the comparison folds case. Doing that inside the walk keeps the space constant — stripping the text first rebuilds the copy the pointers were meant to avoid.

The order of the checks matters. Both pointers must be allowed to skip before either compares, and each skip has to re-test the loop condition, or a text ending in punctuation walks the right pointer past the left one.

## Pseudocode

```text
procedure IS-PALINDROME(s)
  l ← 0; r ← |s| − 1
  while l < r
    if s[l] is not alphanumeric then l ← l + 1; continue
    if s[r] is not alphanumeric then r ← r − 1; continue
    if lower(s[l]) ≠ lower(s[r]) then return false   // one mismatch settles it
    l ← l + 1; r ← r − 1
  return true                                        // the pointers met
```

## Complexity

O(n) time in the worst case, O(1) in the best, and O(1) space. Reversing is O(n) time and O(n) space, always.

## When to use

Validating input, and as the inner test of larger problems: palindrome partitioning, the longest palindromic subsequence, and the "palindrome after deleting one character" variant, which is this walk with one permitted skip.

## Pitfalls

An empty text and a single character are both palindromes; `l <= r` still works but compares the middle with itself. What counts as a character is a question, not a given: case folding differs by language, and combining marks mean a code point is not a letter. And a text with no letters at all comes back yes — correct, and rarely expected.
