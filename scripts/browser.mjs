import { spawn } from 'node:child_process';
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
 * Launches Chromium, and says the right thing when there is not one.
 *
 * Playwright's own message for a missing browser names `playwright install`, which does not
 * work in this repository: the dependency is `playwright-core`, which ships the same CLI but
 * deliberately downloads no browser of its own. Someone following that advice gets "command not
 * found" from a tool telling them how to fix a tool, which is a bad first ten minutes.
 *
 * @param {import('playwright-core').BrowserType} chromium
 * @returns {Promise<import('playwright-core').Browser>}
 */
export async function launchChromium(chromium) {
  try {
    return await chromium.launch(chromiumLaunchOptions());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Two forms, and the difference is a capital letter: "Executable doesn't exist at <cache>"
    // when the download is missing, "Failed to launch chromium because executable doesn't exist
    // at <path>" when CHROMIUM_PATH points at nothing. Matching only the first was a bug in
    // this very handler, found by pointing it at a path that is not there.
    if (!/executable doesn't exist/i.test(message)) throw error;
    throw new Error(
      'No Chromium to drive. Install the one this version of Playwright expects:\n\n' +
        '  pnpm exec playwright-core install chromium\n\n' +
        'Not `playwright install`: this repository depends on `playwright-core`, which has the ' +
        'same CLI and no browser. To point at one you already have, set CHROMIUM_PATH.',
      { cause: error },
    );
  }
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

/**
 * Builds the app, unless the caller says the build is already fresh.
 *
 * Here rather than in either script because both of them measure `dist`, and a stale `dist` is
 * measured silently as if it were current — the layout gate's header claimed it built the app
 * long before it did. `--no-build` is for a tight loop where the caller knows better.
 *
 * @param {boolean} skip
 * @returns {Promise<void>}
 */
export async function build(skip = false) {
  if (skip) return;
  /** @type {Promise<void>} */
  const built = new Promise((resolve, reject) => {
    const proc = spawn('npx', ['vite', 'build'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += String(d)));
    proc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`vite build exited with ${String(code)}\n${stderr.slice(-2000)}`));
    });
  });
  await built;
}

/**
 * A preview server on `port`, already answering by the time this resolves.
 *
 * Shared because getting it wrong looks like a hang rather than an error, and because a script
 * that needs a server by hand is a script the gate cannot run — which is how `evidence.mjs` came
 * to be the one browser script nothing checked.
 *
 * @param {number} port
 * @returns {Promise<import('node:child_process').ChildProcess>}
 */
export async function serve(port) {
  const base = `http://127.0.0.1:${String(port)}`;
  const server = spawn(
    'npx',
    ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'],
    // Its own process group, so the whole tree goes when it is killed: `npx` forks the real
    // server, and killing the wrapper alone leaves that child holding the port and the calling
    // script's stdio pipes open, which keeps the event loop alive after the work is done.
    { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  const dead = new Promise((_, reject) => {
    server.on('exit', (code) => {
      reject(new Error(`preview server exited with ${String(code ?? 'signal')}`));
    });
  });
  const up = (async () => {
    for (let i = 0; i < 100; i++) {
      try {
        const res = await fetch(base, { signal: AbortSignal.timeout(500) });
        if (res.ok) return;
      } catch {
        /* not yet */
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`preview server did not answer on ${base}`);
  })();
  await Promise.race([up, dead]);
  return server;
}

/**
 * Stops a server started by `serve`, with the whole process group it leads.
 *
 * SIGTERM rather than SIGKILL because the preview server shuts its sockets down on it, and the
 * layout gate has exited cleanly that way for every run it has ever made.
 *
 * @param {import('node:child_process').ChildProcess} server
 */
export function stop(server) {
  try {
    if (server.pid !== undefined) process.kill(-server.pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
}
