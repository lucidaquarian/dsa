import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { resetCoachMarks } from '@/hooks/useCoachMarks';
import { readVisitor, resetVisitor } from '@/hooks/useVisitor';

afterEach(() => {
  cleanup();
});

/**
 * The first-visit callouts are dismissed by default, so that only the test that is about them
 * has to think about them. Left showing, they would take focus and add a second button named
 * "Next" to every algorithm page a test renders. The one test that wants them calls
 * `resetCoachMarks()` itself after clearing storage.
 */
beforeEach(() => {
  // Not every test file is a browser. `tests/worker/sql.test.ts` runs under the node
  // environment so it can open a real SQLite database, and there is no `localStorage` there —
  // nor anything in that file that wants one.
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem('algogarden.coached', '1');
  resetCoachMarks();
  localStorage.setItem('algogarden.coached', '1');
  // The app opens behind a sign-in screen, so every test that renders a route would otherwise
  // be measuring the gate. Seeded here for the same reason the coach marks are dismissed here:
  // only the test that is *about* the door should have to think about it, and that one clears
  // this itself. `resetVisitor` is what makes the write visible — the hook caches its read.
  localStorage.setItem('algogarden.visitor', 'Ada');
  resetVisitor();
  // Warmed, not just written. Seven test files clear storage in their own `beforeEach` to test
  // progress, which runs after this one, and the hook reads storage lazily — so a seed left
  // cold is read back empty and every one of those files ends up measuring the door. Warming
  // it models what a browser actually does, too: storage does not evaporate underneath a live
  // page, and the cache is in the hook precisely so a session holds its visitor.
  readVisitor();
});

// jsdom does not implement scrollIntoView, which the code panel calls on the active line.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => undefined;
}
