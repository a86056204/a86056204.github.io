/* End-to-end tests in a real browser.
 *   npm install && npx playwright install chromium
 *   npm test                      all tests
 *   node tests/e2e.mjs repair     only tests whose name contains "repair"
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { serve } from '../tools/serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const project = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/utr/'; // like a GitHub Pages project site
const SAMPLES = ['circuit-link', 'spark-run', 'core-guard'];

const tests = [];
const test = (name, run) => tests.push({ name, run });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let browser;

/* Helpers ------------------------------------------------------------------- */

const stop = (server) => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); });

/** A server whose behaviour a test can change while it runs, and which records requests. */
async function site({ dir = join(project, 'site') } = {}) {
  const control = { intercept: null, log: [] };
  const options = {
    dir, port: 0, base: BASE,
    intercept: async (path, req, res) => {
      control.log.push({ path, url: req.url });
      return control.intercept ? control.intercept(path, req, res) : false;
    },
  };
  let server = await serve(options);
  const { port } = server.address();
  return Object.assign(control, {
    url: `http://localhost:${port}${BASE}`,
    stop: () => stop(server),
    start: async () => { server = await serve({ ...options, port }); },
  });
}

/** A throwaway copy of the project that a test may edit and rebuild. */
async function projectCopy() {
  const dir = await mkdtemp(join(tmpdir(), 'utr-test-'));
  for (const name of ['site', 'tools']) await cp(join(project, name), join(dir, name), { recursive: true });
  return dir;
}
const build = (root, ...extra) => execFileSync(process.execPath, [join(project, 'tools/build.mjs'), `--root=${root}`, ...extra], { encoding: 'utf8', stdio: 'pipe' });
const edit = async (path, change) => writeFile(path, change(await readFile(path, 'utf8')));

async function session(server, { allow = [], path = '', ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US', acceptDownloads: true, ...options });
  const problems = [];
  context.on('page', (page) => {
    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = `${message.text()} ${message.location().url || ''}`;
      if (!allow.some((rule) => rule.test(text))) problems.push(text);
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(server.url + path);
  await ready(page);
  return {
    context, page,
    async done() {
      await context.close();
      assert.deepEqual(problems, [], 'the browser console reported problems');
    },
  };
}

const ready = (page) => page.waitForSelector('html[data-ready="true"]');
const goto = async (page, hash) => { await page.evaluate((to) => { location.hash = to; }, hash); };
const record = (page, id) => page.evaluate((game) => JSON.parse(localStorage.getItem('utr:state')).installed[game] || null, id);
const stats = (page, id) => page.evaluate((game) => JSON.parse(localStorage.getItem('utr:state')).stats[game] || null, id);
const gameCaches = (page) => page.evaluate(async () => (await caches.keys()).filter((n) => n.startsWith('utr-game:')).sort());
const saveKeys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('utr:save:')).sort());

async function open(page, id) {
  await goto(page, `#/game/${id}`);
  await page.waitForSelector(`.stage[data-sync="${id}"]`);
}
const state = (page, value) => page.waitForSelector(`.core[data-state="${value}"]`);

async function install(page, id) {
  await open(page, id);
  await page.click('.core');
  await state(page, 'installed');
}

async function play(page, id) {
  await open(page, id);
  await page.click('.core');
  const element = await page.waitForSelector('.player iframe');
  const frame = await element.contentFrame();
  await frame.waitForFunction(() => document.readyState === 'complete' && Boolean(window.UTR));
  await page.waitForSelector('.player-loading', { state: 'hidden' });
  return frame;
}

async function leave(page) {
  await page.click('.player-back');
  await page.waitForSelector('.player', { state: 'detached' });
}

/** The cached text of one installed file. */
const cached = (page, id, file) => page.evaluate(async ([game, path]) => {
  const saved = JSON.parse(localStorage.getItem('utr:state')).installed[game];
  const cache = await caches.open(`utr-game:${game}:${saved.build}`);
  const response = await cache.match(new URL(`play/${game}/${saved.build}/${path}`, document.baseURI).href);
  return response ? response.text() : null;
}, [id, file]);

const sha = (text) => createHash('sha256').update(text).digest('hex');

/* Tests --------------------------------------------------------------------- */

test('home loads under a subfolder with all sample games', async () => {
  const server = await site();
  const { page, done } = await session(server);
  assert.equal(await page.title(), 'UTR Games');
  assert.equal(await page.locator('.rail .cell').count(), SAMPLES.length);
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  await state(page, 'available');
  // A mangled link still opens the launcher.
  await goto(page, '#/game/%E0%A4%A');
  await state(page, 'available');
  await goto(page, '#/nowhere');
  await page.waitForSelector('.stage');
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  assert.equal(scope, server.url);
  for (const image of await page.locator('img').all()) assert.ok(await image.evaluate((img) => img.complete && img.naturalWidth > 0), 'an image did not load');
  await done();
  await server.stop();
});

test('downloads and plays all three games, keeping scores and saves', async () => {
  const server = await site();
  const { page, done } = await session(server);
  for (const id of SAMPLES) await install(page, id);
  assert.equal((await gameCaches(page)).length, 3);

  let frame = await play(page, 'circuit-link');
  assert.ok(frame.url().includes(`${BASE}play/circuit-link/`), frame.url());
  const board = await frame.locator('#board').boundingBox();
  await page.mouse.click(board.x + board.width / 2, board.y + board.height / 2);
  await frame.waitForFunction(() => document.getElementById('turns').textContent === '1');
  await frame.press('#board', 'ArrowRight');
  await frame.press('#board', 'Space');
  await frame.waitForFunction(() => Number(document.getElementById('turns').textContent) >= 1);
  await leave(page);
  assert.ok((await saveKeys(page)).includes('utr:save:circuit-link:progress'));

  frame = await play(page, 'spark-run');
  await frame.click('#go');
  await frame.waitForFunction(() => Number(document.getElementById('score').textContent) > 0);
  // With no input the runner soon hits something, which reports the score.
  await frame.waitForSelector('#panel', { state: 'visible', timeout: 40000 });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('utr:state')).stats['spark-run']?.best > 0);
  await leave(page);

  frame = await play(page, 'core-guard');
  await frame.click('#go');
  await frame.click('#swap');
  await page.waitForTimeout(1500);
  await page.keyboard.press('ArrowLeft');
  await leave(page);
  const stat = await stats(page, 'core-guard');
  assert.equal(stat.plays, 1);
  assert.ok(stat.seconds >= 1, 'play time was recorded');
  assert.ok(await page.locator('.facts').textContent().then((s) => s.includes('Time played')));

  // The browser's Back button closes a game too.
  await play(page, 'circuit-link');
  await page.goBack();
  await page.waitForSelector('.player', { state: 'detached' });
  await state(page, 'installed');
  await done();
  await server.stop();
});

test('installed games open and play with the server switched off', async () => {
  const server = await site();
  const { page, done } = await session(server, { allow: [/ERR_CONNECTION_REFUSED|Failed to load resource|Failed to fetch/] });
  await install(page, 'circuit-link');
  await install(page, 'spark-run');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await server.stop();

  await page.reload();
  await ready(page);
  await open(page, 'circuit-link');
  await state(page, 'installed');
  const frame = await play(page, 'circuit-link');
  await frame.waitForSelector('#board');
  await leave(page);
  await goto(page, '#/library');
  await page.waitForSelector('.grid .cell');
  await page.waitForFunction(() => [...document.querySelectorAll('.grid img')].every((i) => i.complete && i.naturalWidth > 0));
  // A deep link and the legal pages work offline as well.
  await page.goto(`${server.url}#/game/spark-run`);
  await ready(page);
  await state(page, 'installed');
  await page.goto(`${server.url}privacy.html`);
  await page.waitForSelector('h1');

  // The browser reporting "offline" greys out downloads.
  await page.goto(server.url);
  await ready(page);
  await page.context().setOffline(true);
  await page.waitForSelector('.banner-offline');
  await open(page, 'core-guard');
  assert.ok(await page.locator('.core').isDisabled());
  await page.context().setOffline(false);
  await server.start();
  await done();
  await server.stop();
});

test('Arabic switches the whole interface to right-to-left and is remembered', async () => {
  const server = await site();
  const { page, done } = await session(server);
  await page.click('.btn-lang');
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  assert.ok((await page.textContent('.nav')).includes('المكتبة'));
  await page.reload();
  await ready(page);
  assert.equal(await page.getAttribute('html', 'lang'), 'ar');
  await install(page, 'circuit-link');
  const frame = await play(page, 'circuit-link');
  assert.equal(await frame.evaluate(() => document.documentElement.dir), 'rtl');
  await leave(page);
  await page.goto(`${server.url}privacy.html`);
  await page.waitForSelector('h1');
  await done();
  await server.stop();
});

test('keyboard, search, Arabic spelling and favorites', async () => {
  const server = await site();
  const { page, done } = await session(server);
  const selected = () => page.getAttribute('.stage', 'data-sync');
  const first = await selected();
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await selected(), first);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await selected(), first);
  await page.click('[data-focus="favorite"]');
  assert.equal(await page.getAttribute('[data-focus="favorite"]', 'aria-pressed'), 'true');

  await page.keyboard.press('/');
  await page.waitForFunction(() => document.activeElement?.id === 'search');
  await page.fill('#search', 'runner');
  assert.equal(await page.locator('.grid .cell').count(), 1);
  await page.fill('#search', 'الدايره'); // typed without hamza or ta marbuta
  assert.equal(await page.getAttribute('.grid .cell', 'data-game'), 'circuit-link');
  assert.equal(await page.locator('.grid .cell').count(), 1);
  await page.fill('#search', 'zzzz');
  assert.ok(await page.locator('.empty').isVisible());
  await page.fill('#search', '');
  await page.click('[data-filter="favorites"]');
  assert.equal(await page.locator('.grid .cell').count(), 1);
  await page.click('[data-filter="installed"]');
  assert.equal(await page.locator('.grid .cell').count(), 0);
  await done();
  await server.stop();
});

test('a paused download survives a reload and resumes without starting over', async () => {
  const server = await site();
  let slow = true;
  server.intercept = async (path, req) => {
    if (slow && path.startsWith('games/spark-run/') && req.url.includes('?v=') && !/index\.html|style\.css/.test(path)) await wait(4000);
    return false;
  };
  const { page, done } = await session(server);
  await open(page, 'spark-run');
  await page.click('.core');
  await state(page, 'downloading');
  await page.waitForFunction(async () => {
    const name = (await caches.keys()).find((n) => n.startsWith('utr-game:spark-run:'));
    return name && (await (await caches.open(name)).keys()).length >= 2;
  });
  await page.click('.core');
  await state(page, 'paused');
  const saved = await page.evaluate(async () => {
    const name = (await caches.keys()).find((n) => n.startsWith('utr-game:spark-run:'));
    return (await (await caches.open(name)).keys()).map((r) => r.url.split('/').pop());
  });
  assert.equal(await record(page, 'spark-run'), null);

  await page.reload();
  await ready(page);
  await open(page, 'spark-run');
  await state(page, 'paused');
  await goto(page, '#/downloads');
  await page.waitForSelector('.row[data-state="paused"]');
  slow = false;
  server.log.length = 0;
  await open(page, 'spark-run');
  await page.click('.core');
  await state(page, 'installed');
  const again = server.log.filter((r) => r.url.includes('?v=')).map((r) => r.path.split('/').pop());
  for (const file of saved) assert.ok(!again.includes(file), `${file} was downloaded twice`);
  assert.equal(again.length, 5 - saved.length);

  // Cancel removes the partial files.
  slow = true;
  await open(page, 'circuit-link');
  server.intercept = async (path, req) => { if (req.url.includes('?v=')) await wait(2000); return false; };
  await page.click('.core');
  await state(page, 'downloading');
  await page.click('[data-focus="cancel"]');
  await state(page, 'available');
  assert.deepEqual((await gameCaches(page)).filter((n) => n.includes('circuit-link')), []);
  await done();
  await server.stop();
});

test('a damaged or missing download is refused and can be retried', async () => {
  const server = await site();
  const original = await readFile(join(project, 'site/games/core-guard/game.js'));
  server.intercept = (path, req, res) => {
    if (path !== 'games/core-guard/game.js') return false;
    res.writeHead(200, { 'Content-Type': 'text/javascript', 'Content-Length': original.length });
    res.end(Buffer.alloc(original.length, 32));
    return true;
  };
  const { page, done } = await session(server, { allow: [/Failed to load resource/] });
  await open(page, 'core-guard');
  await page.click('.core');
  await state(page, 'error');
  assert.match(await page.textContent('.stage-note'), /doesn’t match/);
  assert.equal(await record(page, 'core-guard'), null);

  server.intercept = (path, req, res) => {
    if (path !== 'games/core-guard/game.js') return false;
    res.writeHead(404);
    res.end();
    return true;
  };
  await page.click('.core');
  await page.waitForFunction(() => /missing from the server/.test(document.querySelector('.stage-note').textContent));
  server.intercept = null;
  await page.click('.core');
  await state(page, 'installed');
  await done();
  await server.stop();
});

test('repair restores files that were damaged or removed on the device', async () => {
  const server = await site();
  const { page, done } = await session(server);
  await install(page, 'circuit-link');
  const good = sha(await readFile(join(project, 'site/games/circuit-link/game.js'), 'utf8'));
  const damage = (remove) => page.evaluate(async (gone) => {
    const saved = JSON.parse(localStorage.getItem('utr:state')).installed['circuit-link'];
    const cache = await caches.open(`utr-game:circuit-link:${saved.build}`);
    const key = new URL(`play/circuit-link/${saved.build}/game.js`, document.baseURI).href;
    if (gone) await cache.delete(key); else await cache.put(key, new Response('broken'));
  }, remove);

  await damage(false);
  await page.click('[data-focus="details"]');
  await page.click('.dialog button:has-text("Check files")');
  await page.waitForSelector('.toast:has-text("Repairing")');
  await page.keyboard.press('Escape');
  await state(page, 'installed');
  assert.equal(sha(await cached(page, 'circuit-link', 'game.js')), good);

  await damage(true);
  await page.click('.core');
  await state(page, 'broken');
  await page.click('.core');
  await state(page, 'installed');
  assert.equal(sha(await cached(page, 'circuit-link', 'game.js')), good);
  await done();
  await server.stop();
});

test('an update downloads only changed files, automatically or on request', async () => {
  const root = await projectCopy();
  const game = join(root, 'site/games/circuit-link');
  const server = await site({ dir: join(root, 'site') });
  const { page, done } = await session(server);
  await install(page, 'circuit-link');
  const firstCache = (await gameCaches(page))[0];

  const release = async (version, marker) => {
    await edit(join(game, 'style.css'), (css) => `${css}\n/* ${marker} */\n`);
    await edit(join(game, 'game.json'), (json) => JSON.stringify({ ...JSON.parse(json), version }, null, 2));
    build(root);
  };
  const downloads = () => server.log.filter((r) => r.path.startsWith('games/circuit-link/') && r.url.includes('?v=')).map((r) => r.path.split('/').pop());

  await release('1.0.1', 'second release');
  server.log.length = 0;
  await goto(page, '#/downloads');
  await page.click('[data-focus="check"]');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('utr:state')).installed['circuit-link'].version === '1.0.1');
  assert.deepEqual(downloads(), ['style.css']);
  assert.match(await cached(page, 'circuit-link', 'style.css'), /second release/);
  const after = await gameCaches(page);
  assert.equal(after.length, 1);
  assert.notEqual(after[0], firstCache);

  await goto(page, '#/settings');
  await page.click('.switch');
  await release('1.0.2', 'third release');
  await goto(page, '#/downloads');
  await page.click('[data-focus="check"]');
  await page.waitForSelector('.btn-update');
  assert.equal((await record(page, 'circuit-link')).version, '1.0.1');
  // The old version stays playable until the player updates.
  await open(page, 'circuit-link');
  await state(page, 'update');
  await page.click('[data-focus="play-current"]');
  await page.waitForSelector('.player iframe');
  await leave(page);
  await state(page, 'update');
  await page.click('.core');
  await state(page, 'installed');
  assert.equal((await record(page, 'circuit-link')).version, '1.0.2');
  await done();
  await server.stop();
  await rm(root, { recursive: true, force: true });
});

test('a new launcher version is offered and keeps downloaded games', async () => {
  const root = await projectCopy();
  const server = await site({ dir: join(root, 'site') });
  const { page, done } = await session(server);
  await install(page, 'circuit-link');
  await edit(join(root, 'site/assets/css/app.css'), (css) => `${css}\n/* next launcher */\n`);
  build(root);
  await page.reload();
  await ready(page);
  await page.waitForSelector('.banner-update');
  await Promise.all([page.waitForEvent('load'), page.click('.banner-update button')]);
  await ready(page);
  assert.match(await page.evaluate(async () => (await fetch('assets/css/app.css')).text()), /next launcher/);
  assert.equal(await page.locator('.banner-update').count(), 0);
  await open(page, 'circuit-link');
  await state(page, 'installed');
  assert.equal((await page.evaluate(async () => (await caches.keys()).filter((n) => n.startsWith('utr-shell:')))).length, 1);
  await done();
  await server.stop();
  await rm(root, { recursive: true, force: true });
});

test('uninstall removes the files and, if asked, the saved progress', async () => {
  const server = await site();
  const { page, done } = await session(server);
  await install(page, 'circuit-link');
  await play(page, 'circuit-link');
  await leave(page);
  for (const deleteSaves of [false, true]) {
    if (deleteSaves) await install(page, 'circuit-link');
    await goto(page, '#/downloads');
    await page.click('[data-focus="remove-circuit-link"]');
    if (deleteSaves) await page.check('#confirm-extra');
    await page.click('dialog button[value="ok"]');
    await page.waitForSelector('.row', { state: 'detached' });
    assert.deepEqual(await gameCaches(page), []);
    assert.equal(await record(page, 'circuit-link'), null);
    assert.equal((await saveKeys(page)).length, deleteSaves ? 0 : 1);
  }
  await done();
  await server.stop();
});

test('backup saves progress to a file and restores it', async () => {
  const server = await site();
  const { page, done } = await session(server);
  await install(page, 'circuit-link');
  await play(page, 'circuit-link');
  await leave(page);
  const before = await page.evaluate(() => localStorage.getItem('utr:save:circuit-link:progress'));
  await goto(page, '#/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-focus="export"]')]);
  const file = join(await mkdtemp(join(tmpdir(), 'utr-backup-')), download.suggestedFilename());
  await download.saveAs(file);
  await page.evaluate(() => localStorage.removeItem('utr:save:circuit-link:progress'));
  await page.setInputFiles('input[type="file"]', file);
  await page.click('dialog button[value="ok"]');
  await page.waitForSelector('.toast:has-text("Backup restored")');
  assert.equal(await page.evaluate(() => localStorage.getItem('utr:save:circuit-link:progress')), before);

  await writeFile(file, '{"hello": 1}');
  await page.setInputFiles('input[type="file"]', file);
  await page.waitForSelector('.toast:has-text("isn’t a UTR Games backup")');

  // "Erase everything" starts from scratch.
  await page.click('[data-focus="erase"]');
  await Promise.all([page.waitForEvent('load'), page.click('dialog button[value="ok"]')]);
  await ready(page);
  assert.deepEqual(await gameCaches(page), []);
  assert.deepEqual(await saveKeys(page), []);
  await done();
  await server.stop();
});

test('the device answers range requests and explains missing files', async () => {
  const server = await site();
  const { page, done } = await session(server, { allow: [/404/] });
  await install(page, 'circuit-link');
  const result = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const { build: id } = JSON.parse(localStorage.getItem('utr:state')).installed['circuit-link'];
    const part = await fetch(`play/circuit-link/${id}/index.html`, { headers: { Range: 'bytes=0-9' } });
    const tail = await fetch(`play/circuit-link/${id}/index.html`, { headers: { Range: 'bytes=-5' } });
    const gone = await fetch(`play/circuit-link/${id}/nothing.png`);
    return { status: part.status, body: await part.text(), range: part.headers.get('content-range'), tail: (await tail.text()).length, gone: gone.status, page: await gone.text() };
  });
  assert.equal(result.status, 206);
  assert.equal(result.body.length, 10);
  assert.match(result.range, /^bytes 0-9\/\d+$/);
  assert.equal(result.tail, 5);
  assert.equal(result.gone, 404);
  assert.match(result.page, /file is missing/);
  await done();
  await server.stop();
});

test('without offline support the games still play online', async () => {
  const server = await site();
  server.intercept = (path, req, res) => {
    if (path !== 'sw.js') return false;
    res.writeHead(404);
    res.end();
    return true;
  };
  const { page, done } = await session(server, { allow: [/404|ServiceWorker/] });
  await state(page, 'online');
  const frame = await play(page, 'circuit-link');
  assert.ok(frame.url().includes(`${BASE}games/circuit-link/`), frame.url());
  await leave(page);
  await done();
  await server.stop();
});

test('phones: no sideways scrolling in either language', async () => {
  const server = await site();
  for (const [width, height] of [[320, 640], [390, 844], [844, 390]]) {
    for (const lang of ['en', 'ar']) {
      const { page, done } = await session(server, { viewport: { width, height }, isMobile: true, hasTouch: true, path: `?lang=${lang}` });
      await install(page, 'circuit-link');
      const check = async (where) => {
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(extra <= 0, `${where} scrolls sideways by ${extra}px at ${width}x${height} (${lang})`);
        const outside = await page.evaluate(() => [...document.querySelectorAll('.topbar *, .stage-info *, .page *, .dialog *, .player-bar *')]
          .filter((el) => { const box = el.getBoundingClientRect(); return box.width > 1 && (box.right > innerWidth + 1 || box.left < -1); })
          .map((el) => el.className?.baseVal ?? el.className ?? el.tagName).slice(0, 4));
        assert.deepEqual(outside, [], `${where} has content off screen at ${width}x${height} (${lang})`);
      };
      await check('home');
      await page.click('[data-focus="details"]');
      await check('details');
      await page.keyboard.press('Escape');
      for (const hash of ['#/library', '#/downloads', '#/settings']) {
        await goto(page, hash);
        await page.waitForSelector('.page');
        await check(hash);
      }
      await play(page, 'circuit-link');
      await check('player');
      await done();
    }
  }
  await server.stop();
});

test('the browser considers the launcher installable', async () => {
  const server = await site();
  const { page, context, done } = await session(server);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const devtools = await context.newCDPSession(page);
  const manifest = await devtools.send('Page.getAppManifest');
  assert.deepEqual(manifest.errors, []);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  // Test browser windows are private, which Chromium reports as its own reason.
  assert.deepEqual(installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []);
  const data = JSON.parse(manifest.data);
  for (const image of [...data.icons, ...data.screenshots]) {
    const size = await page.evaluate(async (src) => {
      const bitmap = await createImageBitmap(await (await fetch(src)).blob());
      return `${bitmap.width}x${bitmap.height}`;
    }, image.src);
    assert.equal(size, image.sizes, image.src);
  }
  await done();
  await server.stop();
});

test('a built site has the right addresses and a working "page not found"', async () => {
  const root = await projectCopy();
  const server = await site({ dir: join(root, 'site') });
  await edit(join(root, 'site/studio.json'), (json) => JSON.stringify({ ...JSON.parse(json), owner: 'Test Studio <&>', contactEmail: 'hello@example.com' }));
  build(root, `--site-url=${server.url}`);
  build(root, `--site-url=${server.url}`, '--check');
  const html = await readFile(join(root, 'site/index.html'), 'utf8');
  assert.ok(html.includes(`content="${server.url}assets/img/og-image.png"`));
  const { page, done } = await session(server, { allow: [/404/] });
  await page.goto(`${server.url}privacy.html`);
  await page.waitForSelector('a[href="mailto:hello@example.com"]');
  assert.ok((await page.textContent('body')).includes('Test Studio <&>'));
  // Pages other than the launcher show their latest text without waiting for a new version.
  await edit(join(root, 'site/terms.html'), (text) => text.replace('</h1>', ' (revised)</h1>'));
  await page.goto(`${server.url}terms.html`);
  await page.waitForSelector('h1:has-text("(revised)")');
  await page.goto(`${server.url}no/such/page`);
  await page.click('#home');
  await ready(page);
  assert.equal(page.url().split('#')[0], server.url);
  await done();
  await server.stop();
  await rm(root, { recursive: true, force: true });
});

/** Reads a ZIP file's central directory. Enough for what the publisher writes. */
function unzip(data) {
  const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  assert.ok(end >= 0, 'not a ZIP file');
  const files = new Map();
  let at = data.readUInt32LE(end + 16);
  for (let i = 0; i < data.readUInt16LE(end + 10); i++) {
    const method = data.readUInt16LE(at + 10);
    const packed = data.readUInt32LE(at + 20);
    const nameLength = data.readUInt16LE(at + 28);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength);
    const local = data.readUInt32LE(at + 42);
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    const body = data.subarray(start, start + packed);
    files.set(name, method === 8 ? inflateRawSync(body) : Buffer.from(body));
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return files;
}

test('the publisher page makes a package that matches the build', async () => {
  const root = await projectCopy();
  const source = join(await mkdtemp(join(tmpdir(), 'utr-game-')), 'Neon Maze');
  await cp(join(project, 'site/games/spark-run'), source, { recursive: true });
  await rm(join(source, 'game.json'));
  await mkdir(join(source, 'sounds'));
  await writeFile(join(source, 'sounds/beep.bin'), Buffer.alloc(200000, 7));
  await writeFile(join(source, '.DS_Store'), 'ignored');

  const context = await browser.newContext({ acceptDownloads: true, locale: 'en-US' });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(pathToFileURL(join(project, 'tools/publisher.html')).href);
  assert.ok(await page.locator('#create').isDisabled());
  await page.setInputFiles('#listFile', join(root, 'site/catalog.json'));
  await page.setInputFiles('#folder', source);
  await page.waitForSelector('#details:not([hidden])');
  assert.equal(await page.inputValue('[name="id"]'), 'neon-maze');
  await page.fill('[name="title.en"]', 'Neon Maze');
  await page.fill('[name="title.ar"]', 'متاهة النيون');
  await page.fill('[name="description.en"]', 'Find the exit.');
  await page.uncheck('input[data-game="core-guard"]');
  await page.waitForSelector('#create:not([disabled])');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#create')]);
  const files = unzip(await readFile(await download.path()));
  assert.ok(files.has('site/games/neon-maze/sounds/beep.bin'));
  assert.ok(![...files.keys()].some((n) => n.includes('DS_Store')));
  assert.equal(files.get('site/games/neon-maze/sounds/beep.bin').length, 200000);

  // Follow the page's instructions, then let the build confirm the result.
  await rm(join(root, 'site/games/core-guard'), { recursive: true });
  for (const [name, data] of files) {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), data);
  }
  const catalog = files.get('site/catalog.json').toString();
  build(root);
  assert.equal(await readFile(join(root, 'site/catalog.json'), 'utf8'), catalog, 'publisher and build disagree');

  // A game hosted elsewhere stays listed after a build.
  await page.fill('[name="id"]', 'far-game');
  await page.fill('[name="hostedAt"]', 'https://files.example.com/far-game');
  await page.waitForSelector('#create:not([disabled])');
  const [second] = await Promise.all([page.waitForEvent('download'), page.click('#create')]);
  const remote = unzip(await readFile(await second.path()));
  assert.ok(remote.has('upload-to-your-host/far-game/index.html'));
  await writeFile(join(root, 'site/catalog.json'), remote.get('site/catalog.json'));
  build(root);
  const listed = JSON.parse(await readFile(join(root, 'site/catalog.json'), 'utf8')).games.find((g) => g.id === 'far-game');
  assert.equal(listed.base, 'https://files.example.com/far-game/');
  assert.deepEqual(problems, []);
  await context.close();
  await rm(root, { recursive: true, force: true });
});

/** Stands in for the Android side of the app: records requests and answers them. */
const fakeApp = () => {
  if (window !== window.top) return;
  window.sent = [];
  window.earn = true;
  window.UTRNative = {
    postMessage(text) {
      const message = JSON.parse(text);
      window.sent.push(message);
      const reply = (data) => setTimeout(() => this.onmessage?.({ data: JSON.stringify(data) }), 30);
      const known = () => Boolean(localStorage.getItem('fake:age'));
      if (message.type === 'age') localStorage.setItem('fake:age', message.year);
      if (message.type === 'hello' || message.type === 'age') reply({ type: 'state', askAge: !known(), ready: known(), privacy: known() });
      if (message.type === 'show') reply({ type: 'result', id: message.id, ok: window.earn });
      if (message.type === 'save') reply({ type: 'result', id: message.id, ok: true });
    },
  };
};
const sent = (page, type) => page.evaluate((wanted) => window.sent.filter((m) => m.type === wanted), type);

async function appSession(server) {
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, locale: 'en-US', hasTouch: true });
  const problems = [];
  context.on('page', (page) => page.on('pageerror', (error) => problems.push(error.message)));
  await context.addInitScript(fakeApp);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  await page.goto(server.url);
  await ready(page);
  return { page, async done() { await context.close(); assert.deepEqual(problems, []); } };
}

test('app: asks the age once, without a default, and cannot be skipped', async () => {
  const server = await site();
  const { page, done } = await appSession(server);
  const dialog = page.locator('#age-dialog');
  await dialog.waitFor();
  assert.equal(await page.locator('#age-year').inputValue(), '');
  assert.ok(await page.locator('#age-dialog button[type="submit"]').isDisabled());
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await goto(page, '#/library');
  await dialog.waitFor();
  await page.click('#age-dialog button[lang="ar"]');
  await page.waitForSelector('#age-dialog:has-text("في أي سنة وُلدت؟")');
  await page.click('#age-dialog button[lang="en"]');
  await page.waitForSelector('#age-dialog:has-text("What year were you born?")');
  assert.equal(await dialog.count(), 1);
  assert.deepEqual(await sent(page, 'age'), []);
  await page.selectOption('#age-year', '2016');
  await page.click('#age-dialog button[type="submit"]');
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(await sent(page, 'age'), [{ type: 'age', year: 2016 }]);
  await page.reload();
  await ready(page);
  await wait(300);
  assert.equal(await dialog.count(), 0);

  await goto(page, '#/settings');
  await page.click('[data-focus="ad-privacy"]');
  assert.equal((await sent(page, 'privacy')).length, 1);
  assert.equal(await page.locator('h2:text-is("Install UTR Games")').count(), 0);
  await page.click('[data-focus="export"]');
  await page.waitForSelector('.toast:has-text("Backup saved")');
  const [file] = await sent(page, 'save');
  assert.equal(JSON.parse(file.data).app, 'utr-games');
  await done();
  await server.stop();
});

test('app: a hint is given only after the ad is watched to the end', async () => {
  const server = await site();
  const { page, done } = await appSession(server);
  await page.selectOption('#age-year', '1990');
  await page.click('#age-dialog button[type="submit"]');
  await install(page, 'circuit-link');
  const frame = await play(page, 'circuit-link');
  assert.deepEqual((await sent(page, 'immersive')).at(-1), { type: 'immersive', on: true });
  const board = () => frame.evaluate(() => window.UTR.load('progress'));
  await frame.waitForSelector('#ad:visible');
  const start = await board();
  await page.evaluate(() => { window.earn = false; });
  await frame.click('#ad');
  await frame.waitForSelector('#ad:enabled');
  assert.deepEqual((await board()).tiles, start.tiles);
  await page.evaluate(() => { window.earn = true; });
  await frame.click('#ad');
  await frame.waitForFunction(() => window.UTR.load('progress').fixed.length === 1);
  const after = await board();
  const [locked] = after.fixed;
  assert.equal(after.tiles[locked], after.solution[locked]);
  assert.equal((await sent(page, 'show')).length, 2);
  // A game cannot start an ad by itself: it needs the player's tap.
  // (Test calls count as a tap for about five seconds, so ask after that has passed.)
  assert.equal(await frame.evaluate(() => new Promise((resolve) => setTimeout(() => window.UTR.reward().then(resolve), 6000))), false);
  assert.equal((await sent(page, 'show')).length, 2);
  await leave(page);
  assert.deepEqual((await sent(page, 'immersive')).at(-1), { type: 'immersive', on: false });
  await done();
  await server.stop();
});

for (const [id, title] of [['spark-run', 'Power restored'], ['core-guard', 'Extra life']]) {
  test(`app: ${id} offers one second chance per run`, async () => {
    const server = await site();
    const { page, done } = await appSession(server);
    await page.selectOption('#age-year', '1990');
    await page.click('#age-dialog button[type="submit"]');
    await install(page, id);
    const frame = await play(page, id);
    assert.ok(await frame.locator('#ad').isHidden());
    await frame.click('#go');
    await frame.waitForSelector('#ad:visible', { timeout: 90000 });
    await frame.click('#ad');
    await frame.waitForSelector(`#panelTitle:text-is("${title}")`);
    assert.ok(await frame.locator('#ad').isHidden());
    await frame.click('#go');
    await frame.waitForSelector('#panel:visible', { timeout: 90000 });
    assert.ok(await frame.locator('#ad').isHidden(), 'only one second chance');
    await frame.click('#go');
    await frame.waitForSelector('#panel', { state: 'hidden' });
    await done();
    await server.stop();
  });
}

test('in a web browser there are no ads and no age question', async () => {
  const server = await site();
  const { page, done } = await session(server);
  await install(page, 'circuit-link');
  const frame = await play(page, 'circuit-link');
  await wait(300);
  assert.ok(await frame.locator('#ad').isHidden());
  assert.equal(await page.locator('#age-dialog').count(), 0);
  await done();
  await server.stop();
});

test('the build is up to date', async () => {
  build(project, '--check');
});

/* Run ------------------------------------------------------------------------ */

const only = process.argv[2];
browser = await chromium.launch();
let failed = 0;
for (const { name, run } of tests.filter((t) => !only || t.name.includes(only))) {
  const started = Date.now();
  try {
    await run();
    console.log(`  pass  ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (error) {
    failed++;
    console.log(`  FAIL  ${name}\n${String(error.stack || error).replace(/^/gm, '        ')}`);
    for (const context of browser.contexts()) await context.close().catch(() => {});
  }
}
await browser.close();
console.log(failed ? `\n${failed} failed.` : '\nAll tests passed.');
process.exit(failed ? 1 : 0);
