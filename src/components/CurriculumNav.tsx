import { Link } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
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
      {/* No placeholder on the first page of the catalogue. One was held open so Next kept its
          width, greyed out and marked `aria-hidden` — which helps a screen reader and does
          nothing at all for low vision: axe measured the text at 2.59:1, and it was still on
          screen, still unreadable. Next spanning the row for one page is the cheaper trade. */}
      {prev ? (
        <Link
          to={`/${prev.category}/${prev.id}`}
          className="btn h-10 flex-1 justify-center"
          title={prev.name}
        >
          ← Prev
        </Link>
      ) : null}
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
