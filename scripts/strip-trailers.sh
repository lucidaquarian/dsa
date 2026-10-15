#!/usr/bin/env bash
#
# Removes the tool trailers this repository's history carries, and nothing else.
#
# CLAUDE.md has said since the start that commits here carry no co-author or session trailer and
# name no tool. The `commit-msg` hook enforces it for new commits, but it arrived after 58 commits
# had already landed with two lines apiece:
#
#     Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
#     Claude-Session: https://claude.ai/code/session_…
#
# This rewrites those messages. It changes nothing else: no file, no tree, no author, no date. The
# verification below proves that rather than asserting it, and the script refuses to leave the
# repository rewritten if any part of it fails.
#
# It does NOT push. A history rewrite invalidates every existing clone, so publishing it is a
# decision taken by a person, with the command printed at the end.
#
# Usage:  bash scripts/strip-trailers.sh [--branch master]
#
set -euo pipefail

branch=master
if [ "${1:-}" = "--branch" ] && [ -n "${2:-}" ]; then branch=$2; fi

cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "The working tree is not clean. Commit or stash first: a rewrite is hard to unpick from" >&2
  echo "half-finished work." >&2
  exit 1
fi
if ! git rev-parse --verify --quiet "$branch" > /dev/null; then
  echo "No such branch: $branch" >&2
  exit 1
fi

before_head=$(git rev-parse "$branch")
before_count=$(git rev-list --count "$branch")
before_trees=$(mktemp)
before_people=$(mktemp)
after_trees=$(mktemp)
after_people=$(mktemp)
trap 'rm -f "$before_trees" "$before_people" "$after_trees" "$after_people"' EXIT

git rev-list --format='%T' "$branch" | grep -v '^commit' > "$before_trees"
git log --format='%an <%ae>|%ad|%cn <%ce>' --date=iso "$branch" > "$before_people"

carrying=$(git log --format='%B' "$branch" | grep -cE '^Co-Authored-By: Claude|^Claude-Session: ' || true)
if [ "$carrying" -eq 0 ]; then
  echo "Nothing to do: no commit on $branch carries a tool trailer."
  exit 0
fi
echo "$carrying trailer lines across $before_count commits on $branch."

# A ref outside refs/heads, so a later `git branch -D` cannot take the only copy of the old
# history with it. `filter-branch` leaves its own under refs/original, but this one is named.
git update-ref "refs/pre-trailer-rewrite/$branch" "$before_head"
echo "Old history saved at refs/pre-trailer-rewrite/$branch ($before_head)."

# Both patterns are anchored at the start of a line. Prose that mentions CLAUDE.md or a session
# mid-sentence — and there is some — is left alone. Trailing blank lines are trimmed so a message
# does not end in the gap the dropped trailer leaves.
filter=$(mktemp)
cat > "$filter" <<'FILTER'
#!/bin/sh
sed -e '/^Co-Authored-By: Claude/d' -e '/^Claude-Session: /d' | awk '
  { lines[NR] = $0 }
  END {
    last = NR
    while (last > 0 && lines[last] ~ /^[[:space:]]*$/) last--
    for (i = 1; i <= last; i++) print lines[i]
  }
'
FILTER
chmod +x "$filter"

FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch -f --msg-filter "$filter" -- "$branch" > /dev/null
rm -f "$filter"

git rev-list --format='%T' "$branch" | grep -v '^commit' > "$after_trees"
git log --format='%an <%ae>|%ad|%cn <%ce>' --date=iso "$branch" > "$after_people"
after_count=$(git rev-list --count "$branch")
remaining=$(git log --format='%B' "$branch" | grep -cE '^Co-Authored-By: Claude|^Claude-Session: ' || true)

fail() {
  echo "VERIFICATION FAILED: $1" >&2
  echo "Putting $branch back to $before_head. Nothing has been published." >&2
  git reset -q --hard "$before_head" 2>/dev/null || git update-ref "refs/heads/$branch" "$before_head"
  exit 1
}

[ "$after_count" = "$before_count" ] || fail "$before_count commits became $after_count"
[ "$remaining" -eq 0 ] || fail "$remaining trailer lines survived"
cmp -s "$before_trees" "$after_trees" || fail "a commit's tree changed; this rewrite must touch only messages"
cmp -s "$before_people" "$after_people" || fail "an author, committer or date changed"

echo
echo "Verified:"
echo "  $after_count commits, same as before"
echo "  every commit's tree byte-identical, in order"
echo "  authors, committers and dates unchanged"
echo "  0 trailer lines left"
echo
echo "$branch is rewritten locally and nothing has been pushed. To publish:"
echo
echo "    git push --force-with-lease origin $branch"
echo
echo "That invalidates every existing clone of this repository: anyone else holding one has to"
echo "re-clone, or reset their $branch to the new one. To undo instead, before pushing:"
echo
echo "    git reset --hard refs/pre-trailer-rewrite/$branch"
