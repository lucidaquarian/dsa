import { stateInk } from '@/theme/tokens';

/**
 * Marks that say a state without using its colour.
 *
 * Ten state colours cannot all be told apart by a dichromat — `tests/theme/contrast.test.ts`
 * measures eleven pairs that collapse, and no recolouring separates them all. `visited` is the
 * one that matters most: it is painted on a hundred pages, and the colour it collapses with is
 * `compare`, which on a traversal is the thing being distinguished from it.
 *
 * The mark follows the shape rather than the renderer. A node has an inside, so it gets a ring
 * outside it; an edge is a line, so it is dashed; a bar, a grid cell and a hash slot are
 * rectangles, and a rectangle takes a hatch. Three shapes, three marks, one state — so a reader
 * who learns the hatch on a sorting page reads it the same way on a dynamic-programming table.
 */

/** How the hatch is drawn: 45° stripes in the ink the shape's own text is written in. */
const HATCH = (ink: string) =>
  `repeating-linear-gradient(45deg, transparent 0 3px, ${ink} 3px 4.5px)`;

/**
 * The hatch a visited rectangle wears. Absolutely positioned, so whatever draws it has to be a
 * positioned box — every caller already is, because they place themselves on the canvas.
 *
 * Drawn in the state's own ink at low opacity rather than in a fixed grey: the ink is the colour
 * chosen to read on that fill in both schemes, so the stripes carry the same contrast the value
 * inside the shape does.
 */
export function VisitedHatch({ radius }: { radius?: string }) {
  return (
    <span
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage: HATCH(stateInk('visited')),
        opacity: 0.38,
        borderRadius: radius,
      }}
      data-testid="visited-hatch"
      aria-hidden="true"
    />
  );
}
