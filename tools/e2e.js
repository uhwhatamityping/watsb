'use strict';
/* `npm run test:e2e` wrapper.
 *
 * Playwright refuses to load on process.platform === 'android' (Termux), and
 * there are no Android browser builds. Skip cleanly there; run the suite on a
 * desktop or CI where Chromium is available.
 */
const { spawnSync } = require('child_process');

if (process.platform === 'android') {
  console.log('[wren] Playwright has no Android/Termux browser build; skipping E2E.');
  console.log('[wren] Run `npm run test:e2e` on a desktop or CI instead.');
  process.exit(0);
}

let cli;
try {
  cli = require.resolve('@playwright/test/cli');
} catch (err) {
  console.error('[wren] @playwright/test is not installed. Run `npm install` first.');
  process.exit(1);
}

const result = spawnSync(process.execPath, [cli, 'test'].concat(process.argv.slice(2)), {
  stdio: 'inherit'
});
process.exit(result.status == null ? 1 : result.status);
