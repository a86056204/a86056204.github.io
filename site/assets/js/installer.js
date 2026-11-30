/* Downloads, checks, updates, repairs and removes games.
 * Each game version lives in its own cache. A version becomes "installed" only
 * after every file has passed its SHA-256 check, so an interrupted update never
 * damages the version already on the device.
 */
import { store } from './store.js';
import { platform } from './platform.js';

const Keys = self.UTRKeys;
const PARALLEL = 3;
const ATTEMPTS = 3;

class InstallError extends Error {
  constructor(code) { super(code); this.code = code; }
}

const keyFor = (id, build, path) => new URL(Keys.playPath(id, build, path), document.baseURI).href;
const pack = (body, path) => new Response(body, {
  headers: { 'Content-Type': Keys.mime(path), 'Content-Length': String(body.byteLength) },
});

async function sha256(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function matches(response, file) {
  if (!response) return false;
  const body = await response.arrayBuffer();
  return body.byteLength === file.size && (await sha256(body)) === file.sha256;
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });
}

/** Reads a response into a buffer of the expected size, reporting each chunk. */
async function readBody(response, expected, onChunk) {
  if (!response.body?.getReader) {
    const body = await response.arrayBuffer();
    if (body.byteLength !== expected) throw new InstallError('integrity');
    onChunk(body.byteLength);
    return body;
  }
  const reader = response.body.getReader();
  const out = new Uint8Array(expected);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.byteLength > expected) {
      reader.cancel().catch(() => {});
      throw new InstallError('integrity');
    }
    out.set(value, offset);
    offset += value.byteLength;
    onChunk(value.byteLength);
  }
  if (offset !== expected) throw new InstallError('integrity');
  return out.buffer;
}

export function createInstaller({ inUse }) {
  const jobs = new Map();
  const listeners = new Set();
  let running = null;

  const emit = (type, id, extra = {}) => listeners.forEach((listener) => listener({ type, id, ...extra }));

  function progress(job) {
    const now = performance.now();
    if (now - (job.reportedAt || 0) < 80 && job.received < job.total) return;
    job.reportedAt = now;
    emit('progress', job.id);
  }

  const remember = (job) => store.update((s) => { s.pending[job.id] = { build: job.build, received: job.received }; });

  async function removeBuilds(id, keep) {
    const prefix = `${Keys.PREFIX}${id}:`;
    const names = await platform.storage.list();
    await Promise.all(names
      .filter((name) => name.startsWith(prefix) && name !== (keep && Keys.cacheName(id, keep)))
      .map((name) => platform.storage.remove(name)));
  }

  async function discardPartial(job) {
    if (store.state.installed[job.id]?.build !== job.build) {
      await platform.storage.remove(Keys.cacheName(job.id, job.build));
    }
  }

  async function download(job, file, signal) {
    for (let attempt = 0; ; attempt++) {
      let counted = 0;
      try {
        const response = await platform.fileResponse(job.game, file, { signal, attempt });
        if (!response.ok) throw new InstallError(response.status === 404 ? 'missing' : 'network');
        const body = await readBody(response, file.size, (bytes) => {
          counted += bytes;
          job.received += bytes;
          progress(job);
        });
        if ((await sha256(body)) !== file.sha256) throw new InstallError('integrity');
        return body;
      } catch (error) {
        job.received -= counted;
        if (signal.aborted) throw error;
        if (!platform.preview && !navigator.onLine) throw new InstallError('offline');
        const known = error instanceof InstallError;
        const retry = !known || error.code !== 'missing';
        if (!retry || attempt >= ATTEMPTS - 1) throw known ? error : new InstallError('network');
        await sleep(400 * (attempt + 1), signal);
      }
    }
  }

  async function run(job) {
    const { game } = job;
    const { signal } = job.controller;
    const current = store.state.installed[game.id];
    const cache = await platform.storage.open(Keys.cacheName(game.id, game.build));
    let old = null;
    if (current && current.build !== game.build) {
      old = {
        build: current.build,
        cache: await platform.storage.open(Keys.cacheName(game.id, current.build)),
        paths: new Map(current.files.map((f) => [f.sha256, f.path])),
      };
    }

    // Keep files that are already here: from a paused download, or unchanged since the old version.
    job.received = 0;
    const missing = [];
    for (const file of game.files) {
      signal.throwIfAborted();
      const key = keyFor(game.id, game.build, file.path);
      if (await matches(await cache.match(key), file)) { job.received += file.size; continue; }
      if (old?.paths.has(file.sha256)) {
        const copy = await old.cache.match(keyFor(game.id, old.build, old.paths.get(file.sha256)));
        const body = copy && (await copy.arrayBuffer());
        if (body && (await sha256(body)) === file.sha256) {
          await cache.put(key, pack(body, file.path));
          job.received += file.size;
          continue;
        }
      }
      missing.push(file);
    }
    progress(job);

    const needed = missing.reduce((sum, f) => sum + f.size, 0);
    const estimate = await platform.storageEstimate();
    if (estimate?.quota && needed > estimate.quota - (estimate.usage || 0)) throw new InstallError('space');

    const group = new AbortController();
    const stop = () => group.abort(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
    let next = 0;
    let failure = null;
    const worker = async () => {
      while (next < missing.length && !group.signal.aborted) {
        const file = missing[next++];
        try {
          const body = await download(job, file, group.signal);
          group.signal.throwIfAborted();
          await cache.put(keyFor(game.id, game.build, file.path), pack(body, file.path));
        } catch (error) {
          failure ||= error;
          group.abort();
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, missing.length) }, worker));
    signal.removeEventListener('abort', stop);
    signal.throwIfAborted();
    if (failure) throw failure;

    const { files, ...info } = game;
    store.update((s) => {
      s.installed[game.id] = {
        build: game.build,
        version: game.version,
        entry: game.entry,
        size: game.size,
        files,
        info,
        installedAt: s.installed[game.id]?.installedAt || Date.now(),
        updatedAt: Date.now(),
        broken: false,
      };
      delete s.pending[game.id];
    });
    // A game that is open keeps its old files until the next start.
    if (!inUse(game.id)) await removeBuilds(game.id, game.build);
    return { updated: Boolean(old) };
  }

  /* Stops two open tabs from writing the same game at once. */
  const exclusive = (id, task) => (navigator.locks
    ? navigator.locks.request(`utr:install:${id}`, { ifAvailable: true }, (lock) => {
      if (!lock) throw new InstallError('busy');
      return task();
    })
    : task());

  async function pump() {
    if (running) return;
    const job = [...jobs.values()].find((j) => j.status === 'queued');
    if (!job) return;
    running = job;
    job.status = 'downloading';
    job.controller = new AbortController();
    emit('status', job.id);
    job.done = exclusive(job.id, () => run(job));
    try {
      const result = await job.done;
      if (jobs.get(job.id) === job) jobs.delete(job.id);
      emit('done', job.id, result);
    } catch (error) {
      if (!job.controller.signal.aborted && jobs.get(job.id) === job) {
        job.status = 'error';
        job.error = error.code || (error.name === 'QuotaExceededError' ? 'space' : 'unknown');
        if (job.error === 'unknown') console.error(error);
        remember(job);
        emit('status', job.id);
      }
    } finally {
      running = null;
      pump();
    }
  }

  const api = {
    on(listener) { listeners.add(listener); },
    job: (id) => jobs.get(id) || null,
    jobs: () => [...jobs.values()],

    /** Queues a download, update or repair. `game` is a catalog entry. */
    async start(game) {
      const previous = jobs.get(game.id);
      if (previous && previous.build === game.build && ['queued', 'downloading'].includes(previous.status)) return;
      if (previous) {
        jobs.delete(game.id);
        previous.controller?.abort();
        await previous.done?.catch(() => {});
        if (previous.build !== game.build) await discardPartial(previous);
      }
      const job = {
        id: game.id, game, build: game.build, status: 'queued', error: null, total: game.size,
        received: previous?.build === game.build ? previous.received : 0,
      };
      jobs.set(game.id, job);
      remember(job);
      platform.requestPersistence();
      emit('status', game.id);
      pump();
    },

    pause(id) {
      const job = jobs.get(id);
      if (!job || !['queued', 'downloading'].includes(job.status)) return;
      job.status = 'paused';
      job.controller?.abort();
      remember(job);
      emit('status', id);
    },

    resume(id, latest) {
      const job = jobs.get(id);
      if (job) return api.start(latest || job.game);
      return undefined;
    },

    async cancel(id) {
      const job = jobs.get(id);
      if (!job) return;
      jobs.delete(id);
      job.controller?.abort();
      await job.done?.catch(() => {});
      await discardPartial(job);
      store.update((s) => { delete s.pending[id]; });
      emit('status', id);
    },

    async uninstall(id) {
      await api.cancel(id);
      store.update((s) => { delete s.installed[id]; delete s.pending[id]; });
      await removeBuilds(id);
      emit('status', id);
    },

    /** Re-reads every installed file. Returns the number that are missing or damaged. */
    async verify(id) {
      const record = store.state.installed[id];
      if (!record) return 0;
      const cache = await platform.storage.open(Keys.cacheName(id, record.build));
      let bad = 0;
      for (const file of record.files) {
        const key = keyFor(id, record.build, file.path);
        if (!(await matches(await cache.match(key), file))) {
          bad++;
          await cache.delete(key);
        }
      }
      store.update((s) => { if (s.installed[id]) s.installed[id].broken = bad > 0; });
      emit('status', id);
      return bad;
    },

    /** Quick presence check before a game is opened. */
    async isComplete(id) {
      const record = store.state.installed[id];
      if (!record) return false;
      const cache = await platform.storage.open(Keys.cacheName(id, record.build));
      const present = new Set(await cache.keys());
      const complete = record.files.every((f) => present.has(keyFor(id, record.build, f.path)));
      if (complete === record.broken) {
        store.update((s) => { if (s.installed[id]) s.installed[id].broken = !complete; });
        emit('status', id);
      }
      return complete;
    },

    /** On start-up: notices files the browser removed, restores paused downloads, clears leftovers. */
    async reconcile(catalog) {
      for (const id of Object.keys(store.state.installed)) await api.isComplete(id);
      for (const [id, pending] of Object.entries(store.state.pending)) {
        if (jobs.has(id)) continue;
        const game = catalog.games.find((g) => g.id === id && g.build === pending.build);
        if (game) {
          jobs.set(id, { id, game, build: game.build, status: 'paused', error: null, total: game.size, received: pending.received || 0 });
          emit('status', id);
        } else {
          store.update((s) => { delete s.pending[id]; });
        }
      }
      const keep = new Set();
      for (const [id, record] of Object.entries(store.state.installed)) keep.add(Keys.cacheName(id, record.build));
      for (const [id, pending] of Object.entries(store.state.pending)) keep.add(Keys.cacheName(id, pending.build));
      for (const job of jobs.values()) keep.add(Keys.cacheName(job.id, job.build));
      for (const name of await platform.storage.list()) {
        if (name.startsWith(Keys.PREFIX) && !keep.has(name) && !inUse(name.split(':')[1])) await platform.storage.remove(name);
      }
    },

    async removeEverything() {
      for (const id of [...jobs.keys()]) await api.cancel(id);
      for (const name of await platform.storage.list()) {
        if (name.startsWith(Keys.PREFIX)) await platform.storage.remove(name);
      }
    },
  };
  return api;
}
