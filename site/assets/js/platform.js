/* The browser features the launcher relies on: storage, the service worker and downloads. */
import { store } from './store.js';

const Keys = self.UTRKeys;
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
/* Set only by the single-file preview build, which has no server or service worker. */
const preview = window.UTR_PREVIEW || null;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const absolute = (path) => new URL(path, document.baseURI);
const baseOf = (game) => absolute(game.base || `games/${game.id}/`);

function browserStorage() {
  return {
    async open(name) {
      const cache = await caches.open(name);
      return {
        match: (key) => cache.match(key),
        put: (key, response) => cache.put(key, response),
        delete: (key) => cache.delete(key),
        keys: async () => (await cache.keys()).map((request) => request.url),
      };
    },
    remove: (name) => caches.delete(name),
    list: () => caches.keys(),
  };
}

function memoryStorage() {
  const all = new Map();
  return {
    async open(name) {
      if (!all.has(name)) all.set(name, new Map());
      const files = all.get(name);
      return {
        match: async (key) => files.get(key)?.clone(),
        put: async (key, response) => { files.set(key, response); },
        delete: async (key) => files.delete(key),
        keys: async () => [...files.keys()],
      };
    },
    remove: async (name) => all.delete(name),
    list: async () => [...all.keys()],
  };
}

const validGame = (game) => game && ID_PATTERN.test(game.id) && typeof game.build === 'string' && Array.isArray(game.files);

async function fetchJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return { data: await response.json(), stale: response.headers.get('x-utr-cache') === '1' };
}

/* Preview only: stream the bundled text slowly enough to show a download happening. */
function previewResponse(game, file, signal) {
  const bytes = new TextEncoder().encode(preview.files[game.id][file.path]);
  const step = Math.max(256, Math.ceil(bytes.length / 8));
  let offset = 0;
  const body = new ReadableStream({
    async pull(controller) {
      await wait(90 + Math.random() * 120);
      if (signal?.aborted) { controller.error(new DOMException('Aborted', 'AbortError')); return; }
      if (offset >= bytes.length) { controller.close(); return; }
      controller.enqueue(bytes.slice(offset, offset + step));
      offset += step;
    },
  });
  return new Response(body);
}

function previewDocument(game, record, boot) {
  const files = preview.files[game.id];
  const safe = (code) => code.replace(/<\/(script|style)/gi, '<\\/$1');
  const html = files[record?.entry || game.entry]
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (all, path) => (files[path] ? `<style>${safe(files[path])}</style>` : all))
    .replace(/<script src="([^"]+)"><\/script>/g, (all, path) => (files[path] ? `<script>${safe(files[path])}</script>` : all));
  const setup = `<script>window.UTR_BOOT=${JSON.stringify(boot).replace(/</g, '\\u003c')}</script>`;
  return html.replace(/<head>/i, () => `<head>${setup}`);
}

export const platform = {
  preview: Boolean(preview),
  canInstall: false,
  storage: null,
  ready: Promise.resolve(),
  registration: null,

  init({ onShellUpdate, onUnavailable }) {
    if (preview) {
      this.canInstall = true;
      this.storage = memoryStorage();
      store.update((s) => { s.installed = {}; s.pending = {}; });
      return;
    }
    const supported = 'serviceWorker' in navigator && 'caches' in window && window.isSecureContext && Boolean(crypto.subtle);
    if (!supported) return;
    this.canInstall = true;
    this.storage = browserStorage();
    this.ready = this.register(onShellUpdate).catch((error) => {
      console.warn('Offline storage is unavailable:', error);
      this.canInstall = false;
      onUnavailable();
    });
  },

  async register(onShellUpdate) {
    await caches.keys();
    const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    let reloadWanted = false;
    const offer = () => {
      if (!registration.waiting || !navigator.serviceWorker.controller) return;
      onShellUpdate(() => {
        reloadWanted = true;
        registration.waiting?.postMessage('skipWaiting');
      });
    };
    offer();
    registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', offer));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloadWanted) location.reload(); });
    await navigator.serviceWorker.ready;
    this.registration = registration;
  },

  checkForShellUpdate() { this.registration?.update().catch(() => {}); },

  async loadStudio() {
    if (preview) return preview.studio;
    try { return (await fetchJson('studio.json')).data; } catch { return {}; }
  },

  /** Returns the published game list, falling back to the last copy seen on this device. */
  async loadCatalog() {
    if (preview) return { catalog: preview.catalog, stale: false };
    const clean = (data) => {
      if (!data || data.schema !== 1 || !Array.isArray(data.games)) throw new Error('Unknown catalog format');
      return { schema: 1, games: data.games.filter(validGame) };
    };
    try {
      const { data, stale } = await fetchJson('catalog.json');
      const catalog = clean(data);
      store.update((s) => { s.catalog = catalog; });
      return { catalog, stale };
    } catch (error) {
      if (store.state.catalog) return { catalog: clean(store.state.catalog), stale: true };
      throw error;
    }
  },

  fileResponse(game, file, { signal, attempt }) {
    if (preview) return Promise.resolve(previewResponse(game, file, signal));
    const url = new URL(Keys.encodePath(file.path), baseOf(game));
    url.searchParams.set('v', file.sha256.slice(0, 12));
    if (attempt) url.searchParams.set('retry', String(Date.now()));
    return fetch(url, { signal, cache: 'no-store' });
  },

  /** Image addresses to try in order: the installed copy first so covers show offline. */
  coverSources(game, record) {
    const info = game || record?.info;
    if (preview) {
      const text = preview.files[info.id]?.[info.cover];
      return text ? [`data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`] : [];
    }
    const sources = [];
    if (record?.info?.cover && this.canInstall) sources.push(absolute(Keys.playPath(info.id, record.build, record.info.cover)).href);
    if (info.cover) sources.push(new URL(Keys.encodePath(info.cover), baseOf(info)).href);
    return sources;
  },

  /** Where the player's frame should point. `record` is null when playing online. */
  async launchTarget(game, record, lang) {
    const boot = { game: game.id, lang, host: location.origin };
    if (preview) return { srcdoc: previewDocument(game, record, { ...boot, host: '*' }), origin: null };
    let url;
    if (record) {
      await Promise.race([this.ready, wait(5000)]);
      url = absolute(Keys.playPath(game.id, record.build, record.entry));
    } else {
      url = new URL(Keys.encodePath(game.entry || 'index.html'), baseOf(game));
    }
    for (const [name, value] of Object.entries(boot)) url.searchParams.set(name, value);
    return { src: url.href, origin: url.origin };
  },

  async storageEstimate() {
    try { return (await navigator.storage?.estimate?.()) || null; } catch { return null; }
  },
  async isPersisted() {
    try { return Boolean(await navigator.storage?.persisted?.()); } catch { return false; }
  },
  async requestPersistence() {
    if (preview) return false;
    try { return Boolean(await navigator.storage?.persist?.()); } catch { return false; }
  },
};
