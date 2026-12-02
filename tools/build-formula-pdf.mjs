// Builds the downloadable formula handbook PDF from content/formula-handbook.mjs.
//   npm run pdf:formulas    →  public/downloads/learn-and-lead-formula-handbook.pdf
// Maths is typeset with KaTeX; the PDF is printed by headless Chromium (Playwright). Run locally and commit the
// PDF — the Vercel build does not need Chromium.
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import katex from 'katex';

const require = createRequire(import.meta.url);
const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'public', 'downloads', 'learn-and-lead-formula-handbook.pdf');
const book = (await import(pathToFileURL(join(ROOT, 'content', 'formula-handbook.mjs')).href)).default;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Unit names inside formulas (MVA, kV, kA, VA) are set upright, not as italic variables.
const units = (t) => t.replace(/(\\text\{)?(?<![A-Za-z])(MVA|kVA|kV|kA|VA)(?![A-Za-z])/g, (m, wrapped, u) => (wrapped ? m : `\\text{${u}}`));
const tex = (t, displayMode) => katex.renderToString(units(t), { displayMode, throwOnError: true, strict: 'ignore', output: 'html' });
/** Plain text with inline maths between $…$. */
const rich = (s) => String(s || '').split(/(\$[^$]+\$)/g).map((p) => (p.startsWith('$') && p.endsWith('$') && p.length > 2 ? tex(p.slice(1, -1), false) : esc(p))).join('');

const katexCss = pathToFileURL(require.resolve('katex/dist/katex.min.css')).href;
const fontCss = pathToFileURL(require.resolve('@fontsource-variable/plus-jakarta-sans/index.css')).href;
const logo = `data:image/webp;base64,${(await readFile(join(ROOT, 'public', 'brand', 'logo.webp'))).toString('base64')}`;
const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const total = book.sections.reduce((a, s) => a + s.items.length, 0);

const card = (it) => `
  <article class="card">
    <h3>${esc(it.name)}</h3>
    <div class="math">${tex(it.tex, true)}</div>
    ${it.where ? `<p class="where"><span class="tag">Where</span>${rich(it.where)}</p>` : ''}
    ${it.note ? `<p class="note">${rich(it.note)}</p>` : ''}
    ${it.ex ? `<p class="ex"><span class="tag">Example</span>${rich(it.ex)}</p>` : ''}
  </article>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(book.title)}</title>
<link rel="stylesheet" href="${katexCss}"><link rel="stylesheet" href="${fontCss}">
<style>
  @page { size: A4; margin: 16mm 14mm 18mm; }
  :root { --navy:#0c3a63; --teal:#0f766e; --gold:#a87b25; --ink:#0f2230; --muted:#51677a; --line:#d6e3ea; --soft:#f1f6f9; }
  * { box-sizing: border-box; }
  body { margin:0; font-family:"Plus Jakarta Sans Variable", system-ui, sans-serif; color:var(--ink); font-size:10.2pt; line-height:1.45; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .katex { font-size: 1.06em; }
  .katex-display { margin: 0; overflow-x: hidden; }
  /* cover */
  .cover { height: 263mm; display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; page-break-after: always; }
  .cover img { width: 92mm; }
  .cover h1 { font-size: 25pt; letter-spacing:-.02em; margin: 14mm 0 3mm; color: var(--navy); }
  .cover .sub { font-size: 11pt; color: var(--muted); max-width: 140mm; margin: 0; }
  .cover .stats { margin-top: 12mm; display:flex; gap: 6mm; }
  .cover .stats div { border:1px solid var(--line); border-radius: 4mm; padding: 4mm 6mm; min-width: 34mm; }
  .cover .stats b { display:block; font-size: 18pt; color: var(--navy); }
  .cover .stats span { font-size: 8.5pt; color: var(--muted); }
  .cover .foot { margin-top: auto; font-size: 8.5pt; color: var(--muted); }
  .cover .foot b { color: var(--ink); }
  /* contents */
  .toc { page-break-after: always; }
  .toc h2, .sec-head h2 { font-size: 17pt; letter-spacing:-.01em; margin: 0 0 2mm; color: var(--navy); }
  .toc > ol { list-style:none; padding:0; margin: 6mm 0 0; counter-reset: s; }
  .toc > ol > li { counter-increment: s; display:flex; align-items:baseline; gap: 3mm; padding: 3mm 0; border-bottom: 1px solid var(--line); }
  .toc > ol > li::before { content: counter(s, decimal-leading-zero); font-weight: 700; color: var(--teal); width: 9mm; }
  .toc > ol > li b { flex: 1; }
  .toc > ol > li span { color: var(--muted); font-size: 9pt; }
  .howto { margin-top: 8mm; background: var(--soft); border-radius: 3mm; padding: 4mm 5mm; font-size: 9.2pt; }
  .howto b { color: var(--navy); }
  .howto ul { margin: 2mm 0 0; padding-left: 5mm; }
  .howto li { margin: 1mm 0; }
  /* sections */
  section.sec { page-break-before: always; }
  section.sec:first-of-type { page-break-before: auto; }
  .sec-head { border-left: 2.2mm solid var(--teal); padding: 1mm 0 1mm 4mm; margin-bottom: 5mm; break-after: avoid; }
  .sec-head .num { font-size: 8.5pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--teal); }
  .sec-head p { margin: 1mm 0 0; color: var(--muted); font-size: 9.2pt; }
  .card { break-inside: avoid; border: 1px solid var(--line); border-radius: 3mm; padding: 3.2mm 4.2mm 3.4mm; margin: 0 0 3.6mm; }
  .card h3 { margin: 0 0 2mm; font-size: 10.6pt; color: var(--navy); }
  .math { background: var(--soft); border-radius: 2mm; padding: 3mm 3mm; text-align: center; }
  .where, .note, .ex { margin: 2mm 0 0; font-size: 9.2pt; }
  .where > .tag, .ex > .tag { display:inline-block; font-size: 7.4pt; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; padding: .4mm 1.8mm; border-radius: 1mm; margin-right: 2mm; vertical-align: 1px; }
  .where > .tag { background: #e6eef4; color: var(--navy); }
  .ex > .tag { background: #fbf1dc; color: var(--gold); }
  .note { color: #23394a; }
  .end { margin-top: 8mm; text-align:center; font-size: 8.5pt; color: var(--muted); }
</style></head><body>
  <div class="cover">
    <img src="${logo}" alt="Learn &amp; Lead">
    <h1>${esc(book.title)}</h1>
    <p class="sub">${esc(book.subtitle)}</p>
    <div class="stats">
      <div><b>${total}</b><span>formula cards</span></div>
      <div><b>${book.sections.length}</b><span>subjects</span></div>
      <div><b>90%</b><span>of the paper is Electrical</span></div>
    </div>
    <p class="foot">Learn &amp; Lead · Edition ${esc(today)}<br>Designed &amp; developed by <b>Engr. M. Kawish Sharif</b><br>Independent study material — not affiliated with WAPDA or CTS.</p>
  </div>
  <div class="toc">
    <h2>Contents</h2>
    <ol>${book.sections.map((s) => `<li><b>${esc(s.title)}</b><span>${s.items.length} cards</span></li>`).join('')}</ol>
    <div class="howto"><b>How to use this handbook</b>
      <ul>
        <li>Each card gives the formula, what every symbol means, when to use it and the trap examiners build into the options.</li>
        <li><b>Example</b> lines are quick one-step numericals in the style of the paper — cover the answer and try them.</li>
        <li>Revise one subject a day; in the final week read the whole handbook every morning.</li>
        <li>Most common slips: a missing √3, line vs phase values, RMS vs peak, and powers of ten.</li>
      </ul>
    </div>
  </div>
  ${book.sections.map((s, i) => `
  <section class="sec">
    <div class="sec-head"><div class="num">Section ${String(i + 1).padStart(2, '0')}</div><h2>${esc(s.title)}</h2>${s.intro ? `<p>${rich(s.intro)}</p>` : ''}</div>
    ${s.items.map(card).join('')}
  </section>`).join('')}
  <p class="end">Learn &amp; Lead — practise these formulas in the app: Practice → Numerical drill, and the Formula sheet under Notes.</p>
</body></html>`;

const dir = await mkdtemp(join(tmpdir(), 'formula-pdf-'));
const file = join(dir, 'handbook.html');
await writeFile(file, html);
const { chromium } = require('playwright'); // via require so a globally installed Playwright is found
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(file).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await mkdir(join(ROOT, 'public', 'downloads'), { recursive: true });
await page.pdf({
  path: OUT, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: `<div style="width:100%;font:7.5pt system-ui,sans-serif;color:#7a8c99;padding:0 14mm;display:flex;justify-content:space-between">
    <span>Learn &amp; Lead · ${esc(book.title)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`Wrote ${OUT.replace(ROOT, '')} — ${total} cards in ${book.sections.length} sections`);
