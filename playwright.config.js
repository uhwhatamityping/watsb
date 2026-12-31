'use strict';
/* Playwright configuration for `npm run test:e2e`.
 *
 * Playwright has no Android/Termux browser build. `tools/e2e.js` skips the
 * command there with a clear message, so the rest of the tooling still works.
 */
module.exports = {
  testDir: './tests/e2e',
  timeout: 45000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8080',
    viewport: { width: 390, height: 844 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'npm start',
    url: 'http://127.0.0.1:8080/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 60000
  }
};
