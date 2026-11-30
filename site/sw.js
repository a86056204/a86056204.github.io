/* UTR Games service worker.
 * Keeps the launcher available offline and serves downloaded games from this device.
 */
importScripts('shell-manifest.js', 'assets/js/keys.js');

const Keys = self.UTRKeys;
const SHELL = `utr-shell:${self.UTR_SHELL.version}`;
const RUNTIME = 'utr-runtime';
const scope = new URL(self.registration.scope);
const at = (path) => new URL(Keys.encodePath(path), scope).href;
const PLAY = new URL('play/', scope).pathname;
const GAMES = new URL('games/', scope).pathname;
const SHELL_URLS = new Set(self.UTR_SHELL.files.map(at));
/* These change when games are published, so the network is asked first. */
const LIVE = new Set(['catalog.json', 'studio.json'].map(at));

/* Some hosts redirect "page.html" to "page". A redirected response can't answer a page visit. */
async function unredirected(response) {
  if (!response.redirected) return response;
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers });
}

/* Nice to have offline, but not worth failing the installation over. */
async function warmRuntime() {
  const cache = await caches.open(RUNTIME);
  await Promise.allSettled([...LIVE].map((url) => cache.add(url)));
  const catalog = await (await cache.match(at('catalog.json')))?.json();
  await Promise.allSettled((catalog?.games || [])
    .filter((game) => game.cover)
    .map((game) => cache.add(new URL(Keys.encodePath(game.cover), new URL(game.base, scope)).href)));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await Promise.all(self.UTR_SHELL.files.map(async (file) => {
      const response = await fetch(at(file), { cache: 'reload' });
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      await cache.put(at(file), await unredirected(response));
    }));
    await warmRuntime().catch(() => {});
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('utr-shell:') && n !== SHELL).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

const MISSING = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>File missing</title><body style="margin:0;display:grid;place-content:center;min-height:100vh;background:#0d0a2b;color:#f1f0ff;font:16px/1.7 system-ui;text-align:center;padding:24px">
<p>A game file is missing. Go back and choose Repair.</p><p lang="ar" dir="rtl">أحد ملفات اللعبة مفقود. ارجع واختر «إصلاح».</p>`;

/* Audio and video players ask for parts of a file. */
async function partial(response, range) {
  const blob = await response.blob();
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return new Response(blob, { headers: response.headers });
  const start = match[1] ? Number(match[1]) : Math.max(0, blob.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), blob.size - 1) : blob.size - 1;
  if (start > end || start >= blob.size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  }
  const headers = new Headers(response.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${blob.size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(blob.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers });
}

/* play/<game>/<build>/<file> is answered only from that downloaded version. */
async function fromGame(request, url) {
  const missing = () => new Response(MISSING, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  let id;
  let build;
  let file;
  try {
    const parts = url.pathname.slice(PLAY.length).split('/').map(decodeURIComponent);
    [id, build] = parts;
    file = parts.slice(2).join('/');
  } catch {
    return missing();
  }
  if (!id || !build) return missing();
  if (!file || file.endsWith('/')) file += 'index.html';
  const key = new URL(Keys.playPath(id, build, file), scope).href;
  const response = await caches.match(key, { cacheName: Keys.cacheName(id, build) });
  if (!response) return missing();
  const range = request.headers.get('range');
  return range ? partial(response, range) : response;
}

async function networkFirst(request, key) {
  const cache = await caches.open(RUNTIME);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) await cache.put(key, response.clone());
    if (response.status < 500) return response;
    throw new Error(`Server error ${response.status}`);
  } catch {
    const saved = await cache.match(key);
    if (!saved) return Response.error();
    const headers = new Headers(saved.headers);
    headers.set('X-UTR-Cache', '1');
    return new Response(saved.body, { status: saved.status, headers });
  }
}

/* The launcher itself opens from this device. Other pages, such as the privacy
 * policy, show their latest text when online and the saved copy when not. */
async function page(request, url) {
  const name = url.pathname.slice(scope.pathname.length);
  const launcher = name === '' || name === 'index.html';
  const cache = await caches.open(SHELL);
  const saved = async () => {
    for (const file of launcher ? ['index.html'] : [name, `${name}.html`]) {
      const copy = await cache.match(new URL(file, scope).href);
      if (copy) return copy;
    }
    return null;
  };
  if (launcher) {
    const copy = await saved();
    if (copy) return copy;
  }
  try {
    const response = await fetch(request);
    if (response.status < 500) return response;
    return (await saved()) || response;
  } catch {
    return (await saved()) || Response.redirect(scope.href, 302);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const bare = url.origin + url.pathname;

  if (url.pathname.startsWith(PLAY)) event.respondWith(fromGame(request, url));
  else if (LIVE.has(bare)) event.respondWith(networkFirst(request, bare));
  else if (request.mode === 'navigate') event.respondWith(page(request, url));
  else if (SHELL_URLS.has(bare)) {
    event.respondWith(caches.match(bare, { cacheName: SHELL }).then((saved) => saved || fetch(request)));
  } else if (url.pathname.startsWith(GAMES) && request.destination === 'image') {
    event.respondWith(networkFirst(request, bare));
  }
  // Everything else, including game downloads, goes straight to the network.
});
