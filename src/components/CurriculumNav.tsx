import { Link } from 'react-router';
import { registry } from '@/algorithms';
import { nextInCurriculum, prevInCurriculum } from '@/engine/curriculum';

/**
 * The two buttons that close the page: where you have been, and where to go next.
 *
 * The pair is deliberately lopsided. "Next" names the algorithm and carries the page's only
 * filled button, because reading order is the thing the curriculum is for; "Prev" is a plain
 * back-link and does not need to say what it goes back to — you have just come from there.
 */
export function CurriculumNav({ algorithmId }: { algorithmId: string }) {
  const prevId = prevInCurriculum(algorithmId);
  const nextId = nextInCurriculum(algorithmId);
  const prev = prevId === undefined ? undefined : registry.byId(prevId);
  const next = nextId === undefined ? undefined : registry.byId(nextId);
  if (!prev && !next) return null;
  return (
    <nav className="flex shrink-0 gap-2" aria-label="Curriculum">
      {prev ? (
        <Link
          to={`/${prev.category}/${prev.id}`}
          className="btn h-10 flex-1 justify-center"
          title={prev.name}
        >
          ← Prev
        </Link>
      ) : (
        // Held open so the Next button keeps its width and place on the first page of the
        // catalogue, rather than stretching across the rail for one page only.
        <span
          className="btn text-ink-muted h-10 flex-1 cursor-default justify-center opacity-60"
          aria-hidden="true"
        >
          ← Prev
        </span>
      )}
      {next && (
        <Link
          to={`/${next.category}/${next.id}`}
          className="btn btn-primary h-10 flex-[2] justify-center truncate"
        >
          Next: {next.name} →
        </Link>
      )}
    </nav>
  );
}
