/**
 * Tell the site's one server endpoint that somebody came in.
 *
 * Three rules govern this, and all three are about the door mattering more than the telemetry:
 *
 *  1. It never blocks. The visitor is already through by the time this is called.
 *  2. It never throws. Offline, blocked by an extension, a 500, a DNS failure — all of it is
 *     swallowed, because none of it is the visitor's problem and there is nothing to retry for.
 *  3. It is told once per sign-in, and sends only what the visitor typed into the two fields.
 *     No identifier, nothing about the device, and nothing this module invents; the server adds
 *     a country and a timestamp and records no IP address.
 *
 * `keepalive` matters more than it looks: without it a browser is free to cancel an in-flight
 * request when the page navigates, and signing in navigates immediately.
 */
export const ARRIVAL_ENDPOINT = '/api/arrival';

export function announceArrival(name: string, email: string): void {
  // jsdom and older browsers: no fetch, no announcement, no error.
  if (typeof fetch !== 'function') return;
  try {
    void fetch(ARRIVAL_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* a browser that refuses the call outright */
  }
}
