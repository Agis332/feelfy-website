// Builds lt.html, the Lithuanian page served at https://feelfy.app/lt, from index.html
// (Feelfy PLAN.md W1/W2 step 4). index.html stays the only page edited by hand:
//   node scripts/build-lt.mjs           after every change to index.html, before committing
//   node scripts/build-lt.mjs --check   exits 1 if lt.html is not what index.html builds
// The Lithuanian texts come from index.html's own I18N.lt, so the page shows the same text
// as the LT switch. Every pattern must match exactly as expected, or the build stops.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcPath = join(root, 'index.html');
const outPath = join(root, 'lt.html');
const src = readFileSync(srcPath, 'utf8');

function fail(message) {
  console.error('build-lt: ' + message);
  process.exit(2);
}

// I18N, the object literal from "var I18N = {" to the first line that is "      };".
const open = 'var I18N = ';
const start = src.indexOf(open);
if (start === -1 || src.indexOf(open, start + 1) !== -1) fail('expected one "var I18N = " in index.html');
const end = src.indexOf('\n      };', start);
if (end === -1) fail('the end of I18N not found');
let I18N;
try {
  I18N = new Function('"use strict"; return (' + src.slice(start + open.length, end + '\n      }'.length) + ');')();
} catch (e) {
  fail('I18N could not be read: ' + e.message);
}
const lt = I18N && I18N.lt;
if (!lt || typeof lt.pageTitle !== 'string' || typeof lt.metaDesc !== 'string') fail('I18N.lt.pageTitle or metaDesc missing');

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

// Replaces every match of re, which must match exactly `count` times.
function replaceAll(html, re, replacement, what, count = 1) {
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  const found = (html.match(global) || []).length;
  if (found !== count) fail(`expected ${count} × ${what}, found ${found}`);
  return html.replace(global, replacement);
}

let html = src;

html = replaceAll(html, /^<!DOCTYPE html>\n<html lang="en">\n/, () =>
  '<!DOCTYPE html>\n<!-- Built from index.html by scripts/build-lt.mjs; never edit this file by hand. -->\n<html lang="lt">\n',
  'the doctype and <html lang="en">');
html = replaceAll(html, /<title>[^<]*<\/title>/, () => `<title>${escText(lt.pageTitle)}</title>`, '<title>');
html = replaceAll(html, /<meta name="description" content="[^"]*">/,
  () => `<meta name="description" content="${escAttr(lt.metaDesc)}">`, 'the meta description');
html = replaceAll(html, /<link rel="canonical" href="https:\/\/feelfy\.app\/">/,
  () => '<link rel="canonical" href="https://feelfy.app/lt">', 'the canonical link');
html = replaceAll(html, /<meta property="og:title" content="[^"]*">/,
  () => `<meta property="og:title" content="${escAttr(lt.pageTitle)}">`, 'og:title');
html = replaceAll(html, /<meta property="og:description" content="[^"]*">/,
  () => `<meta property="og:description" content="${escAttr(lt.metaDesc)}">`, 'og:description');
html = replaceAll(html, /<meta property="og:url" content="https:\/\/feelfy\.app\/">/,
  () => '<meta property="og:url" content="https://feelfy.app/lt">', 'og:url');

// The two Privacy Policy links (the form's and the footer's), as the script sets them.
html = replaceAll(html, /href="\/privacy#en"/, () => 'href="/privacy#lt"', 'the Privacy Policy link', 2);
// The footer's Terms and Refund Policy links, the same way.
html = replaceAll(html, /href="(\/terms|\/refund-policy)#en"/, (m, path) => `href="${path}#lt"`, 'the policy link', 2);

// The language buttons, in the header and the mobile menu.
html = replaceAll(html, /data-lang="lt" aria-pressed="false"/, () => 'data-lang="lt" aria-pressed="true"', 'the LT button', 2);
html = replaceAll(html, /data-lang="en" aria-pressed="true"/, () => 'data-lang="en" aria-pressed="false"', 'the EN button', 2);

// Every data-t element holds text only (the script sets its textContent), so its text is
// replaced by I18N.lt's; one that holds markup, or a missing key, stops the build.
const total = (html.match(/\bdata-t="/g) || []).length;
let done = 0;
html = html.replace(/(<([a-z][a-z0-9]*)\b[^>]*\bdata-t="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g, (m, openTag, tag, key, text, closeTag) => {
  if (typeof lt[key] !== 'string') fail(`I18N.lt.${key} missing`);
  done += 1;
  return openTag + escText(lt[key]) + closeTag;
});
if (done !== total) fail(`replaced ${done} of ${total} data-t texts (one holds markup?)`);

if (process.argv.includes('--check')) {
  let current = '';
  try { current = readFileSync(outPath, 'utf8'); } catch (e) {}
  if (current !== html) {
    console.error('build-lt: lt.html is out of date; run node scripts/build-lt.mjs');
    process.exit(1);
  }
  console.log('build-lt: lt.html is up to date');
} else {
  writeFileSync(outPath, html);
  console.log(`build-lt: wrote lt.html (${done} texts)`);
}
