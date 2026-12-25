// Builds the app's three public policy pages (Feelfy PLAN.md B3): app-privacy.html, terms.html and
// refund-policy.html, served at https://feelfy.app/app-privacy, /terms and /refund-policy. Never edit
// them by hand:
//   node scripts/build-policies.mjs           after a change to the app's policy texts or dates, or to
//                                             privacy.html's styles, header or footer
//   node scripts/build-policies.mjs --check   exits 1 if a page is not what they build
// The texts, titles and dates come word for word from the app's repository (src/i18n and
// src/constants/policy.ts), expected at ../Feelfy, or where FEELFY_APP names. The look, the header
// with the language buttons and the footer come from privacy.html. Node 22.18 or later (it reads .ts).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = resolve(process.env.FEELFY_APP || join(root, '..', 'Feelfy'));
const LANGS = ['lt', 'en'];

function fail(message) {
  console.error('build-policies: ' + message);
  process.exit(2);
}

async function appModule(path) {
  try {
    return await import(pathToFileURL(join(app, 'src', path)).href);
  } catch (e) {
    return fail(`the app's src/${path} could not be read: ${e.message}`);
  }
}

const { TERMS_TEXTS } = await appModule('i18n/terms.ts');
const { PRIVACY_TEXTS } = await appModule('i18n/privacy.ts');
const { REFUND_POLICY_TEXTS } = await appModule('i18n/refundPolicy.ts');
const { SETTINGS_TEXTS } = await appModule('i18n/settings.ts');
const { COMMON_TEXTS } = await appModule('i18n/common.ts');
const policy = await appModule('constants/policy.ts');

const PAGES = [
  { file: 'app-privacy', title: 'privacyPolicy', texts: PRIVACY_TEXTS, updated: policy.PRIVACY_UPDATED },
  { file: 'terms', title: 'termsOfService', texts: TERMS_TEXTS, updated: policy.TERMS_UPDATED },
  { file: 'refund-policy', title: 'refundPolicy', texts: REFUND_POLICY_TEXTS, updated: policy.REFUND_POLICY_UPDATED },
];

// privacy.html's own parts, each expected exactly once.
const privacy = readFileSync(join(root, 'privacy.html'), 'utf8');
function part(open, close, what) {
  const start = privacy.indexOf(open);
  const end = privacy.indexOf(close, start);
  if (start === -1 || end === -1 || privacy.indexOf(open, start + 1) !== -1) fail(`expected one ${what} in privacy.html`);
  return privacy.slice(start, end + close.length);
}
const fonts = part('<style>\n  /* Self-hosted fonts', '</style>', 'font style');
const styles = part('<style>\n  *{box-sizing', '</style>', 'page style');
const header = part('<header>', '</header>', 'header');
const footer = part('<footer>', '</footer>', 'footer');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A text's own line breaks, and support's address as a link.
const inline = (s) => esc(s)
  .replace(/support@feelfy\.app/g, '<a href="mailto:support@feelfy.app">support@feelfy.app</a>')
  .replace(/\n/g, '<br>');

// Paragraphs are parted by an empty line; one whose lines all start with "• " is a list.
function bodyHtml(body) {
  return body.split('\n\n').map((block) => {
    const lines = block.split('\n');
    if (!lines.every((line) => line.startsWith('• '))) return `  <p>${inline(block)}</p>`;
    return ['  <ul>', ...lines.map((line) => `    <li>${inline(line.slice(2))}</li>`), '  </ul>'].join('\n');
  }).join('\n');
}

function sectionHtml({ title, body, links, ...rest }) {
  const unknown = Object.keys(rest).filter((key) => key !== 'id');
  if (unknown.length) fail(`a section has a field this script doesn't show: ${unknown.join(', ')}`);
  const html = [`  <h2>${esc(title)}</h2>`, bodyHtml(body)];
  if (links) {
    if (!links.every((link) => link.url.startsWith('https://'))) fail(`a link that isn't https in "${title}"`);
    html.push('  <ul>', ...links.map((link) => `    <li><a href="${esc(link.url)}">${esc(link.label)}</a></li>`), '  </ul>');
  }
  return html.join('\n');
}

function languageHtml(page, lang) {
  const { intro, sections, ...rest } = page.texts[lang];
  if (Object.keys(rest).length) fail(`${page.file}'s texts have a field this script doesn't show: ${Object.keys(rest).join(', ')}`);
  return `<section class="${lang}" lang="${lang}">
  <h1>${esc(SETTINGS_TEXTS[lang][page.title])}</h1>
  <p class="updated">${esc(COMMON_TEXTS[lang].policyUpdated(policy.policyDateText(page.updated, lang)))}</p>
  <p>${inline(intro)}</p>
${sections.map(sectionHtml).join('\n')}
</section>`;
}

function pageHtml(page) {
  const title = { en: SETTINGS_TEXTS.en[page.title], lt: SETTINGS_TEXTS.lt[page.title] };
  return `<!DOCTYPE html>
<!-- Built from the app's own texts by scripts/build-policies.mjs; never edit this file by hand. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(`${title.en} · ${title.lt}`)}</title>
<meta name="description" content="${esc(`Feelfy: ${title.en} · ${title.lt}`)}">
<link rel="canonical" href="https://feelfy.app/${page.file}">
<link rel="icon" type="image/png" sizes="192x192" href="/uploads/favicon.png">
<link rel="apple-touch-icon" sizes="180x180" href="/uploads/apple-touch-icon.png">
${fonts}
${styles}
<style>
  ul{margin:0 0 18px;padding-left:22px}
  li{margin:0 0 8px}
</style>
<script>
  // The language follows the address, as on /privacy: #lt is Lithuanian, anything else English.
  (function () {
    function apply() {
      var lang = location.hash.toLowerCase().indexOf('#lt') === 0 ? 'lt' : 'en';
      var root = document.documentElement;
      root.lang = lang;
      root.setAttribute('data-lang', lang);
      document.title = lang === 'lt' ? ${JSON.stringify(title.lt)} : ${JSON.stringify(title.en)};
    }
    apply();
    window.addEventListener('hashchange', apply);
  })();
</script>
</head>
<body>
<div class="wrap">

${header}

<main>
${LANGS.map((lang) => languageHtml(page, lang)).join('\n\n<hr>\n\n')}
</main>

${footer}

</div>
</body>
</html>
`;
}

let outOfDate = false;
for (const page of PAGES) {
  const outPath = join(root, `${page.file}.html`);
  const html = pageHtml(page);
  if (process.argv.includes('--check')) {
    let current = '';
    try { current = readFileSync(outPath, 'utf8'); } catch (e) {}
    if (current !== html) {
      outOfDate = true;
      console.error(`build-policies: ${page.file}.html is out of date; run node scripts/build-policies.mjs`);
    } else {
      console.log(`build-policies: ${page.file}.html is up to date`);
    }
  } else {
    writeFileSync(outPath, html);
    console.log(`build-policies: wrote ${page.file}.html`);
  }
}
if (outOfDate) process.exit(1);
