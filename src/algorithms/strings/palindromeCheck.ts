import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generatePalindromeCheckInput, palindromeCheckSchema, type TextInput } from './textInput';

const source = `function isPalindrome(s: string): boolean {
  let l = 0, r = s.length - 1;
  while (l < r) {
    if (!isAlnum(s[l])) { l++; continue; }          // skip what does not count
    if (!isAlnum(s[r])) { r--; continue; }
    if (lower(s[l]) !== lower(s[r])) return false;  // one mismatch settles it
    l++; r--;
  }
  return true;                                      // the pointers met without a mismatch
}
`;

const isAlnum = (c: string): boolean => /[a-z0-9]/i.test(c);

/** Strips what does not count and compares with the reverse — the obvious, allocating version. */
export function isPalindromeByReversal(text: string): boolean {
  const kept = Array.from(text)
    .filter(isAlnum)
    .map((c) => c.toLowerCase())
    .join('');
  return kept === Array.from(kept).reverse().join('');
}

export const palindromeCheck = defineAlgorithm({
  id: 'palindrome-check',
  name: 'Palindrome check',
  category: 'string',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['two-pointers', 'palindrome', 'in-place'],
  source: { ts: source },
  inputSchema: palindromeCheckSchema('Was it a car or a cat I saw'),
  generateInput: generatePalindromeCheckInput,
  run(input: TextInput) {
    const chars = Array.from(input.text).slice(0, 28);
    const n = chars.length;
    const t = ArrayTracer.fromString(chars.join(''));

    if (n === 0) {
      t.line(9).say('An empty text is a palindrome, vacuously: there is nothing to disagree.');
      t.auxiliary('check', 'map', { palindrome: 'yes' });
      return t.finish();
    }

    t.line(2)
      .say(
        'Reversing the text and comparing works, but it builds a second copy of it. Two pointers ' +
          'walking inwards need no extra space at all: whatever the ends agree on, the answer ' +
          'depends only on what is left between them.',
      )
      .pointer('l', 0);
    t.pointer('r', n - 1);

    let l = 0;
    let r = n - 1;
    let comparisons = 0;
    let skipped = 0;
    let verdict = true;
    const matched: number[] = [];
    // Highlights replace per style, so both accumulating sets have to be re-sent every time.
    // Marking only the newest skip left one greyed-out character where four were skipped.
    const ignored: number[] = [];

    while (l < r) {
      const left = chars[l] ?? '';
      const right = chars[r] ?? '';
      if (!isAlnum(left)) {
        skipped++;
        ignored.push(l);
        t.line(4)
          .say(`'${left}' is not a letter or a digit, so it does not count: step l past it.`)
          .highlight([...ignored], 'muted');
        l++;
        t.pointer('l', l);
        continue;
      }
      if (!isAlnum(right)) {
        skipped++;
        ignored.push(r);
        t.line(5)
          .say(`'${right}' does not count either: step r past it.`)
          .highlight([...ignored], 'muted');
        r--;
        t.pointer('r', r);
        continue;
      }
      comparisons++;
      if (left.toLowerCase() !== right.toLowerCase()) {
        verdict = false;
        t.line(6)
          .say(
            `'${left}' and '${right}' disagree, ignoring case. One mismatch is enough: this is ` +
              'not a palindrome, and the pointers can stop where they are.',
          )
          .highlight([l, r], 'error');
        break;
      }
      matched.push(l, r);
      t.line(7)
        .say(
          `'${left}' matches '${right}', ignoring case. Both pointers step inwards; everything ` +
            'outside them is settled and never looked at again.',
        )
        .highlight([...matched], 'found');
      t.compare(l, r);
      l++;
      r--;
      t.pointer('l', l);
      t.pointer('r', r);
    }

    if (verdict) {
      t.line(9).say(
        (l !== r
          ? 'The pointers have crossed. '
          : isAlnum(chars[l] ?? '')
            ? `The pointers have met on '${chars[l] ?? ''}', the middle character, which is its ` +
              'own mirror. '
            : `The pointers have met on '${chars[l] ?? ''}', which does not count, so there is ` +
              'nothing left between them. ') +
          `Every pair agreed, so this is a palindrome. It took ` +
          `${plural(comparisons, 'comparison')} and ${plural(skipped, 'skipped character')}, ` +
          'reading each character at most once and storing nothing.',
      );
    }

    t.pointer('l', null);
    t.pointer('r', null);
    t.auxiliary('check', 'map', {
      text: chars.join(''),
      'letters and digits only': chars
        .filter(isAlnum)
        .map((c) => c.toLowerCase())
        .join(''),
      palindrome: verdict ? 'yes' : 'no',
      'character comparisons': comparisons,
    });
    return t.finish();
  },
});
