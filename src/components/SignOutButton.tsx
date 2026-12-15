import { signOut } from '@/hooks/useVisitor';

/**
 * The way back out of the door.
 *
 * It needs no confirmation, because there is nothing to lose by pressing it: signing out forgets
 * the name and nothing else. Progress is kept per browser rather than per visitor — it was that
 * way before the door existed — so a reader who signs out and signs back in under a different
 * name still has every page they have finished.
 *
 * There is no navigation here either. `signOut` tells the store, the store tells `Gate`, and
 * `Gate` is the one place that decides where an unnamed visitor goes. Routing from here as well
 * would be a second answer to a question that already has one.
 */
export function SignOutButton({
  testId,
  className = '',
}: {
  /**
   * Named by where it is, because there are two of them and only one is ever on screen: the
   * header's is CSS-hidden below `sm` rather than unmounted, so both are in the DOM at phone
   * width. One shared id would make `getByTestId` throw the moment the sheet is open, and a
   * test that reached for "the sign-out button" would be reaching for whichever came first.
   */
  testId: 'sign-out-header' | 'sign-out-sheet';
  className?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => {
        signOut();
      }}
      className={className}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
        <path d="M16 17l5-5-5-5" />
        <path d="M21 12H10" />
      </svg>
      Sign out
    </button>
  );
}
