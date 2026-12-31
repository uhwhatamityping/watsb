#!/usr/bin/env node
/* Repository checks that do not need a browser:
 *   - every local file referenced by index.html exists
 *   - every JS file parses (node --check)
 *   - inline JSON blocks are valid
 *   - the document has one <head> close and no duplicate feature scripts
 *   - dist/wren.html is present and self-contained (after a build)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const fail = [];
const warn = [];

function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(root, rel)); }

// 1. index references -------------------------------------------------------
const html = read('index.html');
const refs = [];
for (const re of [/\bhref=["']([^"'#?]+)["']/gi, /\bsrc=["']([^"'#?]+)["']/gi]) {
  let m;
  while ((m = re.exec(html))) {
    const ref = m[1];
    if (/^(https?:)?\/\//i.test(ref) || ref.startsWith('data:') || ref.startsWith('mailto:')) continue;
    if (!/\.(css|js|json|svg|png|webp|ico)$/i.test(ref)) continue;
    if (refs.indexOf(ref) < 0) refs.push(ref);
  }
}
for (const ref of refs) if (!exists(ref)) fail.push('index.html references missing file: ' + ref);

// 2. syntax ----------------------------------------------------------------
const jsFiles = [];
(function walk(dir) {
  for (const name of fs.readdirSync(path.join(root, dir))) {
    const rel = path.posix.join(dir, name);
    const st = fs.statSync(path.join(root, rel));
    if (st.isDirectory()) walk(rel);
    else if (name.endsWith('.js')) jsFiles.push(rel);
  }
})('js');
jsFiles.push(
  'tools/build.js',
  'tools/serve.js',
  'tools/check.js',
  'tools/fix-shebang.js',
  'tools/schema-check.js',
  'tools/e2e.js',
  'tests/logic.test.js',
  'tests/net.test.js',
  'tests/unit/bridge.test.js',
  'tests/e2e/smoke.spec.js'
);
for (const f of jsFiles) {
  if (!exists(f)) continue;
  const r = spawnSync(process.execPath, ['--check', path.join(root, f)], { encoding: 'utf8' });
  if (r.status !== 0) fail.push('syntax error in ' + f + '\n' + (r.stderr || ''));
}

// 3. inline JSON -----------------------------------------------------------
const blocks = ['whimcade-features', 'whimcade-extras', 'whimcade-tuning', 'whimcade-version', 'i18n'];
for (const id of blocks) {
  const re = new RegExp('<script[^>]*id=["\']' + id + '["\'][^>]*>([\\s\\S]*?)</script>', 'i');
  const m = re.exec(html);
  if (!m) { fail.push('missing inline JSON block: ' + id); continue; }
  try { JSON.parse(m[1]); }
  catch (e) { fail.push('invalid JSON in #' + id + ': ' + e.message); }
}

// 4. document structure ----------------------------------------------------
const heads = (html.match(/<\/head>/gi) || []).length;
if (heads !== 1) fail.push('expected one </head>, found ' + heads);
for (const id of ['titleOv', 'pauseOv', 'srcOv']) {
  if (html.indexOf('id="' + id + '"') < 0) fail.push('missing DOM landmark #' + id);
}
const featureScripts = (html.match(/js\/features\//g) || []).length;
if (featureScripts < 9) warn.push('only ' + featureScripts + ' feature scripts linked');

// 5. build artefact --------------------------------------------------------
if (!exists('dist/wren.html')) {
  warn.push('dist/wren.html not built yet (run: node tools/build.js)');
} else {
  const dist = read('dist/wren.html');
  const unresolved = (dist.match(/(?:src|href)=["'](?:js|css)\//g) || []).length;
  if (unresolved) fail.push('dist/wren.html still references ' + unresolved + ' local files');
  if (dist.indexOf('whimcade-version') < 0) fail.push('dist/wren.html is missing the version block');
}

// --------------------------------------------------------------------------
console.log('checked ' + jsFiles.length + ' scripts, ' + refs.length + ' local references, ' + blocks.length + ' JSON blocks');
for (const w of warn) console.warn('warn: ' + w);
if (fail.length) {
  for (const f of fail) console.error('FAIL: ' + f);
  process.exit(1);
}
console.log('ok');
