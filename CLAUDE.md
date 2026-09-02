# AlgoGarden (repo: dsa)

Animated data structures and algorithms visualizer. Read `docs/SPEC.md` (the
full spec) and `docs/PLAN_REVIEW.md` (decisions that supersede parts of the
spec, plus the phased build order) before writing code. Follow
`docs/ADDING_AN_ALGORITHM.md` when adding an algorithm.

## Git conventions

- Branch names use one of four prefixes: `feature/`, `fix/`, `arch/`, `chore/`.
  Examples: `feature/bubble-sort`, `fix/scrubber-drift`, `arch/trace-engine`,
  `chore/ci`.
- Commits are authored as `lucidaquarian` using the repo-local git identity.
  Do not add co-author, session, or tool trailers, and do not mention AI tools
  in commit messages, PR titles, PR bodies, or code comments.
- Commit messages follow conventional commits: `feat(sorting): add heap sort`,
  `fix(playback): clamp seek`, `docs: ...`, `chore: ...`, `test: ...`.
- Do not create pull requests unless asked.

## Code conventions

See `docs/SPEC.md` §10. In short: strict TypeScript with no `any`, algorithms
are deterministic given a seed, snapshots are never mutated after emit, every
engine and algorithm change ships with tests, renderers get smoke tests only.
