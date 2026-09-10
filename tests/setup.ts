import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { resetCoachMarks } from '@/hooks/useCoachMarks';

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
  localStorage.setItem('algogarden.coached', '1');
  resetCoachMarks();
  localStorage.setItem('algogarden.coached', '1');
});

// jsdom does not implement scrollIntoView, which the code panel calls on the active line.
if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => undefined;
}
