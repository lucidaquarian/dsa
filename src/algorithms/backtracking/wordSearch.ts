import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  MOVES,
  generateWordSearch,
  parseLetters,
  wordSearchSchema,
  type WordSearchInput,
} from './input';

const source = `function exists(board: string[][], word: string): boolean {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (search(r, c, 0)) return true;                      // try every first letter
  return false;
}

function search(r: number, c: number, i: number): boolean {
  if (off(r, c) || used[r][c] || board[r][c] !== word[i]) return false;
  used[r][c] = true;                                         // claim this letter
  if (i === word.length - 1) return true;                    // the last one matched
  for (const [dr, dc] of MOVES) {
    if (search(r + dr, c + dc, i + 1)) return true;
  }
  used[r][c] = false;                                        // give it back
  return false;
}
`;

export const wordSearch = defineAlgorithm({
  id: 'word-search',
  name: 'Word search',
  category: 'backtracking',
  structure: 'grid',
  complexity: {
    time: { best: 'O(R·C)', average: 'O(R·C·4^L)', worst: 'O(R·C·4^L)' },
    space: 'O(L)',
  },
  tags: ['backtracking', 'grid', 'dfs', 'strings'],
  source: { ts: source },
  inputSchema: wordSearchSchema,
  generateInput: (seed) => generateWordSearch(seed),
  run(input: WordSearchInput) {
    const letters = parseLetters(input);
    const word = input.word.trim().toUpperCase();
    const rows = letters.length;
    const cols = letters[0]?.length ?? 0;
    const cells: CellValue[][] = letters.map((row) => [...row]);
    const t = GridTracer.fromCells(cells);

    const claimed: CellRef[] = [];
    const used = new Set<string>();
    const key = (r: number, c: number) => `${String(r)},${String(c)}`;
    let tries = 0;
    let undone = 0;
    let starts = 0;

    const show = (matched: number): void => {
      t.auxiliary('word', 'map', {
        'looking for': word
          .split('')
          .map((ch, i) => (i < matched ? ch : ch.toLowerCase()))
          .join(' '),
        'letters claimed': claimed.length,
        'letters given back': undone,
      });
    };

    if (word.length === 0) {
      t.line(4).say('There is no word to look for.').note('empty word');
      t.auxiliary('result', 'map', { found: false });
      return t.finish();
    }

    t.line(2)
      .say(
        `Look for ${word} along a path of neighbouring cells, never using a cell twice. Only ` +
          'the letters matched so far are shown in capitals; a cell is claimed on the way in ' +
          'and given back on the way out.',
      )
      .note('start');
    show(0);

    const search = (r: number, c: number, i: number): boolean => {
      if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
      if (used.has(key(r, c))) return false;
      const letter = letters[r]?.[c];
      const wanted = word[i];
      if (letter !== wanted) return false;

      tries++;
      claimed.push([r, c]);
      used.add(key(r, c));
      t.line(10)
        .say(
          `(${String(r)}, ${String(c)}) holds ${String(letter)}, which is letter ${String(i + 1)} of ${word}.`,
        )
        .pathCell(claimed.map(([pr, pc]) => [pr, pc]));
      t.pointer('here', [r, c]);
      show(i + 1);

      if (i === word.length - 1) {
        t.line(11)
          .say(`That is the last letter. ${word} is spelled out by the claimed path.`)
          .highlightCell([[r, c]], 'found');
        return true;
      }

      for (const [dr, dc] of MOVES) {
        if (search(r + dr, c + dc, i + 1)) return true;
      }

      undone++;
      claimed.pop();
      used.delete(key(r, c));
      t.line(15)
        .say(
          `Every neighbour of (${String(r)}, ${String(c)}) has been followed as far as it goes ` +
            `and none of them spells the rest of ${word}, so this ${String(letter)} cannot be ` +
            `letter ${String(i + 1)} of this path. Give the cell back — another path may still ` +
            'need it.',
        )
        .pathCell(claimed.map(([pr, pc]) => [pr, pc]));
      t.highlightCell([[r, c]], 'error');
      show(i);
      return false;
    };

    let found = false;
    outer: for (let r = 0; r < rows && !found; r++) {
      for (let c = 0; c < cols; c++) {
        if (letters[r]?.[c] !== word[0]) continue;
        starts++;
        t.line(4)
          .say(
            `(${String(r)}, ${String(c)}) holds ${String(word[0])}, so it is worth starting from.`,
          )
          .highlightCell([[r, c]], 'compare');
        if (search(r, c, 0)) {
          found = true;
          break outer;
        }
      }
    }

    t.pointer('here', null);
    t.highlightCell([], 'compare');
    t.highlightCell([], 'error');

    if (found) {
      t.line(11)
        .say(
          `Found after ${plural(starts, 'starting cell')} and ${plural(tries, 'letter')} tried, ` +
            `${plural(undone, 'of which was given back', 'of which were given back')}. What is ` +
            'left claimed is the answer, and nothing else survived.',
        )
        .highlightCell(claimed, 'path');
      t.auxiliary('result', 'map', {
        found: true,
        'letters tried': tries,
        'letters given back': undone,
      });
      return t.finish();
    }

    t.line(5)
      .say(
        `Every starting cell was followed as far as it went and nothing spelled ${word}. All ` +
          `${plural(tries, 'letter')} tried were given back, so the grid is exactly as it started.`,
      )
      .note('not found');
    t.auxiliary('result', 'map', {
      found: false,
      'letters tried': tries,
      'starting cells': starts,
    });
    return t.finish();
  },
});
