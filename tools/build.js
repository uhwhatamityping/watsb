#!/usr/bin/env node
/* Build the self-contained single-file game: dist/wren.html.
 *
 * Inlines every local stylesheet and script in document order. Remote URLs are
 * left alone. This is what the in-game source viewer prefers and what ships as
 * the offline download.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'index.html');
const outDir = path.join(root, 'dist');
const out = path.join(outDir, 'wren.html');

function read(p) { return fs.readFileSync(p, 'utf8'); }

function localPath(ref) {
  if (!ref) return null;
  if (/^(https?:)?\/\//i.test(ref) || ref.startsWith('data:') || ref.startsWith('#')) return null;
  const clean = ref.split('?')[0].split('#')[0];
  const abs = path.resolve(root, clean);
  if (!abs.startsWith(root + path.sep)) return null;
  return abs;
}

function escapeScript(js) {
  // A literal </script> inside a string would terminate the tag.
  return js.replace(/<\/script/gi, '<\\/script');
}
function escapeStyle(css) {
  return css.replace(/<\/style/gi, '<\\/style');
}

let html = read(src);
const missing = [];
let inlined = 0;

html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, (tag) => {
  const m = /\bhref=["']([^"']+)["']/i.exec(tag);
  const abs = m && localPath(m[1]);
  if (!abs) return tag;
  if (!fs.existsSync(abs)) { missing.push(m[1]); return tag; }
  inlined++;
  return '<style data-from="' + m[1] + '">\n' + escapeStyle(read(abs)) + '\n</style>';
});

html = html.replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, pre, ref) => {
  const abs = localPath(ref);
  if (!abs) return tag;
  if (!fs.existsSync(abs)) { missing.push(ref); return tag; }
  inlined++;
  return '<script data-from="' + ref + '">\n' + escapeScript(read(abs)) + '\n</script>';
});

if (!/<!doctype html>/i.test(html)) html = '<!doctype html>\n' + html;
html = html.replace(/<\/head>\s*<\/head>/gi, '</head>');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(out, html, 'utf8');

const left = (html.match(/(?:src|href)=["'](?:js|css)\//g) || []).length;
console.log('built ' + path.relative(root, out) + ' · ' + (html.length / 1024).toFixed(1) + ' KB · ' + inlined + ' files inlined');
if (missing.length) {
  console.error('missing local files: ' + missing.join(', '));
  process.exitCode = 1;
}
if (left) {
  console.error(left + ' unresolved local references remain');
  process.exitCode = 1;
}
