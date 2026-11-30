#!/usr/bin/env node
/* Takes the pictures used by install dialogs, app stores and link previews,
 * using whatever games are in your catalog right now. Run it again after you
 * replace the sample games.
 *
 *   npm install                       once, to get Playwright
 *   npx playwright install chromium   once, to get its browser
 *   node tools/store-images.mjs       (or: npm run images)
 *
 * Writes:
 *   site/assets/img/    install-dialog screenshots and the link preview image
 *   store/screenshots/  desktop 1920x1080 and phone 1080x1920, English and Arabic
 *   store/              Google Play feature graphic, 1024x500
 */
import { createRequire } from 'node:module';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run "npm install" and "npx playwright install chromium" first.');
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const siteImages = join(root, 'site/assets/img');
const storeShots = join(root, 'store/screenshots');
await mkdir(siteImages, { recursive: true });
await mkdir(storeShots, { recursive: true });

const catalog = JSON.parse(await readFile(join(root, 'site/catalog.json'), 'utf8'));
const games = catalog.games.filter((g) => g.status === 'available');
if (!games.length) {
  console.error('Add at least one playable game before taking screenshots.');
  process.exit(1);
}

const server = await serve({ port: 0 });
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();

const DESKTOP = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 };
const PHONE = { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true };

async function capture(device, lang, shots) {
  const context = await browser.newContext({ ...device, locale: lang === 'ar' ? 'ar-EG' : 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${url}?lang=${lang}`);
  await page.waitForSelector('html[data-ready="true"]');

  // Download up to two games so the library shows both kinds of state.
  for (const game of games.slice(0, 2)) {
    await page.evaluate((id) => { location.hash = `#/game/${id}`; }, game.id);
    await page.waitForSelector(`.stage[data-sync="${game.id}"]`);
    await page.click('.core');
    await page.waitForSelector('.core[data-state="installed"]', { timeout: 120000 });
  }

  for (const [hash, file, prepare] of shots) {
    await page.evaluate((to) => { location.hash = to; }, hash);
    await page.waitForTimeout(500);
    if (prepare) await prepare(page);
    await page.evaluate(() => {
      document.querySelector('.toasts')?.replaceChildren();
      document.activeElement?.blur();
      if (!document.querySelector('.player')) window.scrollTo(0, 0);
    });
    await page.waitForTimeout(700);
    await page.screenshot({ path: file });
    console.log(file.slice(root.length + 1));
  }
  await context.close();
}

const first = games[0].id;
const playing = async (page) => {
  await page.waitForSelector('.player iframe');
  await page.waitForTimeout(1500);
};

for (const lang of ['en', 'ar']) {
  const shot = (name) => join(storeShots, `${lang}-${name}.png`);
  await capture(DESKTOP, lang, [
    [`#/game/${first}`, shot('desktop-1-home')],
    ['#/library', shot('desktop-2-library')],
    [`#/play/${first}`, shot('desktop-3-playing'), playing],
    ['#/downloads', shot('desktop-4-downloads')],
  ]);
  await capture(PHONE, lang, [
    [`#/game/${first}`, shot('phone-1-home')],
    ['#/library', shot('phone-2-library')],
    [`#/play/${first}`, shot('phone-3-playing'), playing],
    ['#/downloads', shot('phone-4-downloads')],
  ]);
}

/* The install dialog uses four of them (see manifest.webmanifest). */
for (const [from, to] of [
  ['en-desktop-1-home', 'screenshot-wide-1'], ['en-desktop-2-library', 'screenshot-wide-2'],
  ['en-phone-1-home', 'screenshot-narrow-1'], ['ar-phone-1-home', 'screenshot-narrow-2'],
]) await copyFile(join(storeShots, `${from}.png`), join(siteImages, `${to}.png`));

/* Brand images: the link preview and the Play feature graphic. */
const art = (height) => `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: 'Readex Pro'; src: url('assets/fonts/readex-pro-latin-400-normal.woff2'); unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: 'Readex Pro'; src: url('assets/fonts/readex-pro-arabic-400-normal.woff2'); unicode-range: U+0600-06FF; }
body { margin: 0; width: 1200px; height: ${height}px; position: relative; overflow: hidden; background: #0d0a2b; color: #f1f0ff; font: 30px/1.5 'Readex Pro', sans-serif; }
svg { position: absolute; inset: 0; }
div { position: absolute; left: 88px; top: ${height / 2 - 190}px; width: 640px; }
img { display: block; height: 96px; margin-bottom: 34px; }
p { margin: 0 0 6px; }
p[dir] { text-align: left; color: #ada7dd; }
</style>
<svg viewBox="0 0 1200 ${height}" width="1200" height="${height}">
  <defs>
    <radialGradient id="v"><stop offset="0" stop-color="#7c5cff" stop-opacity=".5"/><stop offset="1" stop-color="#7c5cff" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="940" cy="${height / 2 - 50}" rx="440" ry="380" fill="url(#v)"/>
  <g transform="translate(790 ${height / 2 - 212}) scale(1.5)">
    <path d="M100 -6L200 53V171L100 230L0 171V53Z" fill="none" stroke="#38e8ff" stroke-width="2" opacity=".6"/>
    <path d="M100 8L188 59V165L100 216L12 165V59Z" fill="#d4ff3a" style="filter: drop-shadow(0 0 22px rgba(212, 255, 58, 0.55))"/>
    <path d="M78 70L142 112L78 154Z" fill="#0d0a2b"/>
  </g>
  <g stroke="#35268a" stroke-width="3"><path d="M0 ${height - 104}H1200"/></g>
  <path d="M860 ${height - 104}H1020M940 ${height - 104}V${height / 2 + 114}" stroke="#d4ff3a" stroke-width="4" fill="none"/>
  ${[130, 340, 550, 760].map((x) => `<path d="M${x} ${height - 116}l12 12-12 12-12-12Z" fill="#0d0a2b" stroke="#7c5cff" stroke-width="3"/>`).join('')}
  <path d="M940 ${height - 118}l14 14-14 14-14-14Z" fill="#d4ff3a"/>
  ${[0, 1, 2, 3, 4].map((i) => `<rect x="${852 + i * 36}" y="${height - 62}" width="30" height="9" fill="${i < 4 ? '#d4ff3a' : '#35268a'}"/>`).join('')}
</svg>
<div><img src="assets/brand/logo-en.svg" alt=""><p>Download games and play them, even offline.</p><p dir="rtl" lang="ar">نزّل الألعاب والعبها حتى دون اتصال.</p></div>`;

async function brandImage(width, height, file) {
  const scale = width / 1200;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(`${url}robots.txt`);
  await page.setContent(`${art(Math.ceil(height / scale))}<style>html { zoom: ${scale}; }</style>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file });
  console.log(file.slice(root.length + 1));
  await context.close();
}

await brandImage(1200, 630, join(siteImages, 'og-image.png'));
await brandImage(1024, 500, join(root, 'store/feature-graphic-1024x500.png'));

await browser.close();
server.close();
console.log('\nDone. Run "node tools/build.mjs" before publishing.');
