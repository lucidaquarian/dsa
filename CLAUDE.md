# AlgoGarden (repo: dsa)

Animated data structures and algorithms visualizer. Read `docs/SPEC.md` (the
full spec) and `docs/PLAN_REVIEW.md` (decisions that supersede parts of the
spec, plus the phased build order) before writing code. Follow
`docs/ADDING_AN_ALGORITHM.md` when adding an algorithm.

## Git conventions

- Branch names use one of five prefixes: `feature/`, `fix/`, `arch/`, `design/`,
  `chore/`. Examples: `feature/bubble-sort`, `fix/scrubber-drift`,
  `arch/trace-engine`, `design/review-v2`, `chore/ci`.
- `design/` is for work that comes out of a design review: a pass over how
  existing pages look and read, rather than a new algorithm or a new engine
  capability. Such a branch may still add code it needs — a design that shows
  progress needs somewhere to keep progress — but the reason it exists is the
  review.
- Commits are authored as `lucidaquarian` using the repo-local git identity.
  Do not add co-author, session, or tool trailers, and do not mention AI tools
  in commit messages, PR titles, PR bodies, or code comments.
- Commit messages follow conventional commits: `feat(sorting): add heap sort`,
  `fix(playback): clamp seek`, `docs: ...`, `chore: ...`, `test: ...`.
- Do not create pull requests unless asked.

## Code conventions

See `docs/SPEC.md` §10. In short: strict TypeScript with no `any`, algorithms
are deterministic given a seed, snapshots are never mutated after emit,
renderers get smoke tests only.

## Testing

Engine changes ship with full tests. An algorithm ships with **basic tests**:
correctness against an independent reference on about five seeds, determinism,
and valid line references — the catalogue-wide invariants cover the rest
automatically. Deeper coverage (property sweeps, edge-case batteries,
cross-algorithm agreement, component tests) is deferred and recorded per PR in
`docs/TEST_BACKLOG.md`; add a row there for anything a new PR leaves out.
