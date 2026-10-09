import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const hook = path.resolve(root, '.husky/commit-msg');
const scratch = mkdtempSync(path.join(tmpdir(), 'commit-msg-'));

/**
 * The hook that keeps tool attribution out of the history, run the way husky runs it.
 *
 * `sh -e` is the part worth pinning: husky invokes hooks under errexit, so a search that
 * finds nothing has to report that without failing. Written without that care the hook
 * rejected every clean message and printed nothing, which is the failure mode a human
 * would blame on git.
 */
function verdict(message: string, author?: { name: string; email: string }) {
  const file = path.join(scratch, `m-${String(Math.random()).slice(2)}`);
  writeFileSync(file, message);
  const run = spawnSync('sh', ['-e', hook, file], {
    cwd: root,
    encoding: 'utf8',
    env: author
      ? { ...process.env, GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email }
      : process.env,
  });
  return { refused: run.status !== 0, said: run.stderr };
}

describe('the commit-message guard', () => {
  it('passes a message that describes its change', () => {
    expect(
      verdict('feat(sorting): add heap sort\n\nThe page needed a sift-down to show.\n'),
    ).toEqual({ refused: false, said: '' });
  });

  it('passes a message that names the repository instruction file', () => {
    // CLAUDE.md is a file here, so its name is not the word the hook is looking for.
    expect(verdict('docs: record the local gate in CLAUDE.md\n').refused).toBe(false);
  });

  it('ignores the comments and the diff git appends to the message file', () => {
    const asGitWritesIt = [
      'feat: a thing',
      '# Please enter the commit message for your changes.',
      '# Co-Authored-By: Claude <noreply@anthropic.com>',
      '# ------------------------ >8 ------------------------',
      'diff --git a/x b/x',
      '+Co-Authored-By: Claude <noreply@anthropic.com>',
      '',
    ].join('\n');
    expect(verdict(asGitWritesIt).refused).toBe(false);
  });

  it.each([
    ['a co-author trailer', 'Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>'],
    ['a session trailer', 'Claude-Session: https://claude.ai/code/session_01'],
    ['a bare session trailer', 'Session: 0a1b2c3d'],
    ['a generated-with line', '🤖 Generated with Claude Code'],
    ['a link to the tool', 'See https://claude.com/claude-code for the run.'],
    ['another tool by name', 'Drafted with Copilot.'],
  ])('refuses %s, and quotes the line it refused', (_what, line) => {
    const { refused, said } = verdict(`fix(playback): clamp seek\n\n${line}\n`);
    expect(refused).toBe(true);
    expect(said).toContain(line);
    expect(said).toContain('does not keep');
  });

  it('refuses a commit a tool would sign, whatever the message says', () => {
    const clean = 'chore: tidy the registry\n';
    const { refused, said } = verdict(clean, { name: 'Claude', email: 'noreply@anthropic.com' });
    expect(refused).toBe(true);
    expect(said).toContain('authored as lucidaquarian');
    expect(said).toContain('git config --local user.email');
  });
});
