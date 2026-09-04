import { useEffect } from 'react';

/** Names the page in the browser tab and in the history, which a route change otherwise leaves stale. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
