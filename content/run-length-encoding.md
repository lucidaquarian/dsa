# Run-length encoding

## Intuition

Replace each stretch of one repeated character with a count and the character: "aaabbbccccd" becomes "3a3b4c1d". That is the whole scheme, and it is the simplest compression there is.

The first thing worth understanding is when it fails. A run of one becomes two characters, so every unrepeated character costs an extra one. On text with no repetition the encoding is exactly twice the length — compression that reliably makes things bigger. A run of two breaks even; only runs of three or more save anything.

That is a statement of scope rather than a defect. It is for data that genuinely runs: scanned black-and-white documents, where a line is a long stretch of white; bitmap graphics with flat colour; or the output of a transform that has already grouped like values, which makes it a last stage rather than a first.

It is lossless, unlike most of what people mean by compression: reading a number then a character reproduces the input exactly, with nothing approximated.

The encoding as written has one real problem: a digit in the input is indistinguishable from a count. Real formats fix that with an escape character, a fixed-width count, or a flag bit marking each block as a run or a literal.

## Pseudocode

```text
procedure ENCODE(s)
  out ← empty
  i ← 0
  while i < |s|
    run ← 1
    while i + run < |s| and s[i + run] = s[i]
      run ← run + 1                    // how far the run goes
    append run then s[i] to out        // count, then the character
    i ← i + run
  return out
```

## Complexity

O(n) time — every character is read once, as part of exactly one run. O(n) output space, up to 2n in the worst case, which is the case worth remembering.

## When to use

Fax and simple image formats, sparse bitmaps, and the final stage after a transform that groups like values — the Burrows-Wheeler transform exists largely to make this work on ordinary text.

## Pitfalls

It expands data that does not repeat, so a real format needs a way to fall back to storing the literal. Digits in the input collide with the counts unless something separates them. And a count needs a bound: a run longer than the count's width has to be split into several, which the naive version quietly gets wrong.
