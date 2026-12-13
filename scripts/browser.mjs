import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * How Chromium is launched for both of this repository's browser scripts.
 *
 * Nothing either script does needs the network: the page under test is served from 127.0.0.1.
 * But in a sandbox that refuses egress, Chromium's own startup calls — the component updater,
 * the connectivity check to www.google.com — stall the launch until something gives up, and the
 * flags alone are not enough, because Chromium inherits HTTPS_PROXY from the shell and then
 * blocks inside a proxy that refuses it. So the proxy comes out of its environment too.
 *
 * It lives here rather than in either script because getting it wrong looks like a hang rather
 * than an error, and the two scripts would otherwise drift: `evidence.mjs` was still launching
 * without any of it, which is why it hung here while `layout-check.mjs` did not.
 */
export function chromiumLaunchOptions() {
  const browsersDir = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
  const bundled = path.join(browsersDir, 'chromium');
  return {
    executablePath: process.env.CHROMIUM_PATH ?? (existsSync(bundled) ? bundled : undefined),
    args: [
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-domain-reliability',
      '--disable-sync',
      '--disable-default-apps',
      '--no-first-run',
      '--no-default-browser-check',
      '--no-proxy-server',
    ],
    env: {
      ...process.env,
      HTTP_PROXY: '',
      HTTPS_PROXY: '',
      ALL_PROXY: '',
      http_proxy: '',
      https_proxy: '',
      all_proxy: '',
      NO_PROXY: '127.0.0.1,localhost',
      no_proxy: '127.0.0.1,localhost',
    },
  };
}

/**
 * The readiness signal that matters is the page having drawn.
 *
 * `networkidle` waits for the network to go quiet, which here means waiting for requests that
 * never settle — the same refusal that stalls the launch above.
 *
 * @type {Parameters<import('playwright-core').Page['goto']>[1]}
 */
export const DRAWN = { waitUntil: 'domcontentloaded' };
