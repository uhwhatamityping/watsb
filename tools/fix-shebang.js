'use strict';
/* Termux/Android ships `env` at $PREFIX/bin, but npm package binaries use
 * `#!/usr/bin/env node`. Rewrite the shebangs of installed .bin entries so
 * `npm run dev`, `vitest`, `eslint` and friends work without sudo.
 *
 * This only runs on Termux; it is a no-op on desktop platforms.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

if (process.platform !== 'android') process.exit(0);

const fixer = '/data/data/com.termux/files/usr/bin/termux-fix-shebang';
const bin = path.resolve(__dirname, '..', 'node_modules', '.bin');
if (!fs.existsSync(fixer) || !fs.existsSync(bin)) process.exit(0);

const files = fs.readdirSync(bin).map((name) => path.join(bin, name));
if (!files.length) process.exit(0);

const res = spawnSync(fixer, files, { stdio: 'ignore' });
if (res.status !== 0) {
  console.warn('[wren] termux-fix-shebang failed; npm scripts may not run directly.');
}
