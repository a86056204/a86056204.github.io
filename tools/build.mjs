#!/usr/bin/env node
/* Prepares the site for publishing. No packages to install.
 *
 *   node tools/build.mjs                         rebuild the game list and offline file list
 *   node tools/build.mjs --check                 fail if anything is out of date (changes nothing)
 *   node tools/build.mjs --site-url=https://…    address used in share previews and the sitemap
 *   node tools/build.mjs --root=/other/folder    build a copy of the project
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Catalog = require('./lib/catalog-core.js');

const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const check = args.includes('--check');
const root = resolve(option('root') || join(dirname(fileURLToPath(import.meta.url)), '..'));
const site = join(root, 'site');
const gamesDir = join(site, 'games');

const warnings = [];
const errors = [];
const stale = [];

const hash = (data) => createHash('sha256').update(data).digest('hex');
const readText = (path) => readFile(path, 'utf8');
const readJson = async (path) => {
  try {
    return JSON.parse((await readText(path)).replace(/^﻿/, ''));
  } catch (error) {
    throw new Error(`${path.slice(root.length + 1)} is not valid JSON: ${error.message}`);
  }
};

async function output(relative, content) {
  const path = join(site, relative);
  const before = existsSync(path) ? await readText(path) : null;
  if (before === content) return;
  if (check) stale.push(relative);
  else await writeFile(path, content);
}

async function walk(dir, prefix = '') {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (Catalog.isIgnored(relative)) continue;
    if (entry.isDirectory()) found.push(...(await walk(join(dir, entry.name), relative)));
    else if (entry.isFile()) found.push(relative);
  }
  return found;
}

/* Games --------------------------------------------------------------------- */

async function buildGame(id) {
  const dir = join(gamesDir, id);
  const metaPath = join(dir, Catalog.META_FILE);
  if (!existsSync(metaPath)) {
    if (check) { errors.push(`games/${id} has no ${Catalog.META_FILE}.`); return null; }
    const today = new Date().toISOString().slice(0, 10);
    await writeFile(metaPath, Catalog.serialize(Catalog.template(id, today)));
    warnings.push(`${id}: created games/${id}/${Catalog.META_FILE}. Open it, add a title and description, then build again.`);
  }

  const sdkCopy = join(dir, 'utr-sdk.js');
  if (existsSync(sdkCopy)) {
    const latest = await readText(join(root, 'tools/lib/utr-sdk.js'));
    if ((await readText(sdkCopy)) !== latest) {
      if (check) stale.push(`games/${id}/utr-sdk.js`);
      else await writeFile(sdkCopy, latest);
    }
  }

  let meta;
  try { meta = await readJson(metaPath); } catch (error) { errors.push(error.message); return null; }

  const files = [];
  for (const path of await walk(dir)) {
    const data = await readFile(join(dir, path));
    files.push({ path, size: data.length, sha256: hash(data), text: /\.html?$/i.test(path) ? data.toString('utf8') : undefined });
  }
  const result = await Catalog.describeGame({ id, meta, files, sha256: async (text) => hash(text) });
  errors.push(...result.errors.map((m) => `${id}: ${m}`));
  warnings.push(...result.warnings.map((m) => `${id}: ${m}`));
  return result.errors.length ? null : result.game;
}

async function buildCatalog() {
  const entries = existsSync(gamesDir) ? await readdir(gamesDir, { withFileTypes: true }) : [];
  const games = [];
  for (const entry of entries.filter((e) => e.isDirectory() && !Catalog.isIgnored(e.name)).sort((a, b) => a.name.localeCompare(b.name))) {
    const game = await buildGame(entry.name);
    if (game) games.push(game);
  }
  games.push(...(await hostedElsewhere()));
  return Catalog.catalogOf(games);
}

/* Games whose files live on another server ("hostedAt") and have no folder here,
 * such as those added with tools/publisher.html, stay in the list. */
async function hostedElsewhere() {
  const path = join(site, 'catalog.json');
  if (!existsSync(path)) return [];
  const old = await readJson(path);
  return (old.games || []).filter((g) => Catalog.ID_PATTERN.test(g.id) && /^https:\/\//i.test(g.base) && !existsSync(join(gamesDir, g.id)));
}

/* Pages --------------------------------------------------------------------- */

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function siteAddress(studio) {
  const raw = (option('site-url') || studio.siteUrl || '').trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) { errors.push('"siteUrl" must start with https://'); return null; }
  return new URL(raw.endsWith('/') ? raw : `${raw}/`);
}

async function stampPages(studio, url) {
  const name = studio.name || 'UTR Games';
  const description = [studio.description?.en, studio.description?.ar].filter(Boolean).join(' ');
  const image = url ? new URL('assets/img/og-image.png', url).href : 'assets/img/og-image.png';
  const meta = [
    `<meta name="description" content="${escape(description)}">`,
    url && `<link rel="canonical" href="${escape(url.href)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${escape(name)}">`,
    `<meta property="og:title" content="${escape(name)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    url && `<meta property="og:url" content="${escape(url.href)}">`,
    `<meta property="og:image" content="${escape(image)}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].filter(Boolean).map((line) => `  ${line}`).join('\n');

  const index = await readText(join(site, 'index.html'));
  await output('index.html', index.replace(/(<!-- build:meta -->)[\s\S]*?([ \t]*<!-- \/build:meta -->)/, (all, open, close) => `${open}\n${meta}\n${close}`));

  const values = { name, owner: studio.owner, contactEmail: studio.contactEmail };
  for (const page of ['privacy.html', 'terms.html']) {
    const html = await readText(join(site, page));
    await output(page, html.replace(/(<(\w+)[^>]*\sdata-studio="(\w+)"[^>]*>)([^<]*)(<\/\2>)/g,
      (all, open, tag, key, old, close) => (values[key] ? `${open}${escape(values[key])}${close}` : all)));
  }

  const notFound = await readText(join(site, '404.html'));
  await output('404.html', notFound.replace(/(<a id="home" href=")[^"]*(")/, (all, a, b) => `${a}${url ? escape(url.pathname) : '/'}${b}`));

  const manifest = await readJson(join(site, 'manifest.webmanifest'));
  manifest.name = name;
  manifest.description = studio.description?.en || manifest.description;
  if (url) manifest.id = url.pathname;
  await output('manifest.webmanifest', Catalog.serialize(manifest));

  await output('robots.txt', `User-agent: *\nAllow: /\n${url ? `Sitemap: ${new URL('sitemap.xml', url).href}\n` : ''}`);
  const pages = url ? ['', 'privacy.html', 'terms.html'].map((p) => `  <url><loc>${escape(new URL(p, url).href)}</loc></url>`).join('\n') : '';
  await output('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages}\n</urlset>\n`);
}

/* The files the launcher keeps for offline use. */
async function buildShell() {
  const files = ['index.html', 'privacy.html', 'terms.html', '404.html', 'manifest.webmanifest', 'favicon.ico'];
  for (const folder of ['assets/css', 'assets/js', 'assets/fonts', 'assets/brand', 'assets/icons']) {
    const found = (await walk(join(site, folder))).filter((f) => !/\.txt$/i.test(f)).sort();
    files.push(...found.map((f) => `${folder}/${f}`));
  }
  const digest = createHash('sha256');
  for (const file of [...files, 'sw.js']) {
    // In --check mode the files on disk are what would be published.
    digest.update(file).update(await readFile(join(site, file)));
  }
  const manifest = { version: digest.digest('hex').slice(0, 12), files };
  await output('shell-manifest.js', `/* Generated by tools/build.mjs. */\nself.UTR_SHELL = ${JSON.stringify(manifest, null, 2)};\n`);
  return manifest;
}

/* Run ------------------------------------------------------------------------ */

async function main() {
  const studio = await readJson(join(site, 'studio.json'));
  const url = siteAddress(studio);
  const catalog = await buildCatalog();
  if (errors.length) return report(catalog);

  await output('catalog.json', Catalog.serialize(catalog));
  await stampPages(studio, url);
  await buildShell();

  const checklist = [];
  if (!studio.owner) checklist.push('Add your name or company as "owner" in site/studio.json (shown in the privacy policy and terms).');
  if (!studio.contactEmail) checklist.push('Add "contactEmail" in site/studio.json (app stores require a way to contact you).');
  if (!url) checklist.push('Add "siteUrl" in site/studio.json once you know your address (needed for share previews and the sitemap).');

  let total = 0;
  for (const file of await walk(site)) total += (await stat(join(site, file))).size;
  if (total > 1024 ** 3) warnings.push('The site is larger than 1 GB, the GitHub Pages limit.');
  return report(catalog, checklist, total);
}

function report(catalog, checklist = [], total = 0) {
  const kb = (bytes) => (bytes > 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);
  console.log(`\nGames (${catalog.games.length}):`);
  for (const game of catalog.games) {
    console.log(`  ${game.id.padEnd(24)} v${game.version.padEnd(8)} ${String(game.files.length).padStart(4)} files  ${kb(game.size)}${game.status === 'coming-soon' ? '  (coming soon)' : ''}`);
  }
  if (total) console.log(`\nSite size: ${kb(total)}`);
  if (warnings.length) console.log(`\nWarnings:\n${warnings.map((w) => `  - ${w}`).join('\n')}`);
  if (checklist.length) console.log(`\nBefore publishing:\n${checklist.map((w) => `  - ${w}`).join('\n')}`);
  if (errors.length) {
    console.error(`\nErrors:\n${errors.map((e) => `  - ${e}`).join('\n')}\n\nNothing was published. Fix the errors and build again.`);
    process.exitCode = 1;
  } else if (stale.length) {
    console.error(`\nOut of date (run "node tools/build.mjs"):\n${stale.map((f) => `  - ${f}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log(check ? '\nEverything is up to date.' : '\nDone. Publish the "site" folder.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
