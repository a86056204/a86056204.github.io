/* UTR Games: start-up, navigation and the actions behind every button. */
import { h, icon } from './dom.js';
import { t, pick, size, number, language, setLanguage } from './i18n.js';
import { store } from './store.js';
import { platform } from './platform.js';
import { createInstaller } from './installer.js';
import { createPlayer } from './player.js';
import { createNative } from './native.js';
import { toast, confirmDialog, detailsDialog, closeDialogs, ageDialog } from './ui.js';
import { homeView, libraryView, downloadsView, settingsView, facts } from './views.js';

const VERSION = '1.0.0';
const RECHECK_AFTER = 10 * 60 * 1000;
const PAGES = [['', 'home', 'home'], ['library', 'library', 'grid'], ['downloads', 'downloads', 'download'], ['settings', 'settings', 'sliders']];

const root = document.getElementById('app');
let view = null;
let viewPage = null;
let lastPage = '';
let shellReload = null;
let checkedAt = 0;
let openedFromApp = false;
let opening = null;
let leftGame = null;
let wantsSearch = false;

const installer = createInstaller({ inUse: (id) => player.currentId === id });
const native = createNative({ preview: platform.preview, onState: () => nativeChanged() });
const player = createPlayer({ onExit: () => exitGame(), native });

function parseRoute() {
  const [page = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  // Game IDs are plain ASCII, so a mistyped link can't be allowed to break the page.
  return { page: ['', 'game', 'library', 'downloads', 'settings', 'play'].includes(page) ? page : '', id: /^[a-z0-9-]*$/.test(id) ? id : '' };
}

const app = {
  catalog: null,
  studio: {},
  status: 'loading',
  installPrompt: null,
  version: VERSION,

  logo: () => (platform.preview ? window.UTR_PREVIEW.logos[language()] : `assets/brand/logo-${language()}.svg`),

  /** Everything the interface needs to know about one game, combined from all sources. */
  model(id) {
    const catalog = app.catalog?.games.find((g) => g.id === id) || null;
    const record = store.state.installed[id] || null;
    const info = catalog || record?.info;
    if (!info) return null;
    const job = installer.job(id);
    let status;
    let progress = 0;
    if (info.status === 'coming-soon' && !record) status = 'soon';
    else if (!platform.canInstall) status = 'online';
    else if (job) { status = job.status; progress = job.total ? Math.min(1, job.received / job.total) : 0; }
    else if (record) {
      progress = 1;
      if (record.broken) status = 'broken';
      else if (catalog && catalog.status !== 'coming-soon' && catalog.build !== record.build) status = 'update';
      else status = 'installed';
    } else status = 'available';
    let downloadSize = catalog?.size || 0;
    if (record && catalog) {
      const have = new Set(record.files.map((f) => f.sha256));
      downloadSize = catalog.files.filter((f) => !have.has(f.sha256)).reduce((sum, f) => sum + f.size, 0);
    }
    return {
      id, info, catalog, record, job, status, progress, downloadSize,
      stat: store.stat(id), favorite: store.state.favorites.includes(id), offline: !platform.preview && !navigator.onLine,
    };
  },

  models() {
    const ids = new Set([...(app.catalog?.games || []).map((g) => g.id), ...Object.keys(store.state.installed)]);
    return [...ids].map(app.model).filter(Boolean);
  },

  selectedId() {
    const models = app.catalog?.games || [];
    const wanted = store.state.selected;
    return app.model(wanted) ? wanted : (models[0]?.id || Object.keys(store.state.installed)[0] || null);
  },

  select(id) {
    if (id === app.selectedId()) { view?.core?.focus(); return; }
    store.update((s) => { s.selected = id; });
    history.replaceState(null, '', `#/game/${id}`);
    view?.show(true);
    setTitle();
  },

  go(hash) { if (location.hash === hash) render(); else location.hash = hash; },

  act(action, id) {
    const model = app.model(id);
    if (!model || !action) return;
    if (action === 'play') {
      openedFromApp = true;
      location.hash = `#/play/${id}`;
    } else if (action === 'pause') installer.pause(id);
    else if (!platform.preview && !navigator.onLine) toast(t('note.offlineUnavailable'));
    else if (action === 'resume') installer.resume(id, model.catalog);
    else if (model.catalog) installer.start(model.catalog);
  },

  async cancel(id) {
    const model = app.model(id);
    if (!model?.job) return;
    if (model.job.received > 0) {
      const { ok } = await confirmDialog({ heading: t('confirm.cancel.title'), text: t('confirm.cancel.text'), confirm: t('action.cancel'), danger: true });
      if (!ok) return;
    }
    await installer.cancel(id);
  },

  async uninstall(id) {
    const model = app.model(id);
    if (!model?.record) return;
    const name = pick(model.info.title);
    const { ok, checked } = await confirmDialog({
      heading: t('confirm.uninstall.title', { name }), text: t('confirm.uninstall.text'),
      confirm: t('action.uninstall'), checkbox: t('confirm.uninstall.saves'), danger: true,
    });
    if (!ok) return;
    closeDialogs();
    await installer.uninstall(id);
    if (checked) store.deleteSaves(id);
    toast(t('toast.uninstalled', { name }));
    refreshView(id);
  },

  async verify(id) {
    const bad = await installer.verify(id);
    if (!bad) { toast(t('toast.verified')); return; }
    const model = app.model(id);
    if (model.catalog && navigator.onLine) {
      toast(t('toast.repairing', { count: number(bad) }));
      installer.start(model.catalog);
    } else toast(t('player.missing'));
  },

  favorite(id) {
    store.update((s) => {
      s.favorites = s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id];
    });
    patch(id);
  },

  async share(id) {
    const model = app.model(id);
    const url = new URL(`#/game/${id}`, location.href.split('#')[0]).href;
    const data = { title: pick(model.info.title), text: pick(model.info.tagline), url };
    // The app adds its own Google Play link; the page address inside the app means nothing outside it.
    if (native.inApp) { native.share(`${data.title}: ${data.text}`); return; }
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast(t('toast.copied')); } catch { toast(t('toast.copyFail')); }
  },

  details(id) {
    detailsDialog(() => app.model(id), { facts, onVerify: (g) => app.verify(g), onUninstall: (g) => app.uninstall(g) });
  },

  async refresh({ manual = false } = {}) {
    if (manual && !navigator.onLine && !platform.preview) { toast(t('downloads.checkOffline')); return; }
    if (app.status === 'error') { app.status = 'loading'; render(); }
    try {
      const { catalog, stale } = await platform.loadCatalog();
      const changed = JSON.stringify(catalog) !== JSON.stringify(app.catalog);
      app.catalog = catalog;
      app.status = 'ready';
      if (!stale) checkedAt = Date.now();
      platform.checkForShellUpdate();
      if (changed) { render(); autoUpdate(); }
      if (manual) {
        const updates = app.models().filter((m) => ['update', 'queued', 'downloading'].includes(m.status)).length;
        toast(stale ? t('downloads.checkOffline') : updates ? t('downloads.found', { count: number(updates) }) : t('downloads.upToDate'));
      }
    } catch (error) {
      console.warn(error);
      if (!app.catalog) { app.status = 'error'; render(); }
    }
  },

  async install() {
    const prompt = app.installPrompt;
    if (!prompt) return;
    app.installPrompt = null;
    await prompt.prompt();
    renderShell();
    render();
  },

  setLanguage(lang) {
    store.update((s) => { s.lang = lang; });
    setLanguage(lang);
    const focused = document.activeElement?.dataset?.focus;
    closeDialogs();
    renderShell();
    render();
    if (focused) document.querySelector(`[data-focus="${focused}"]`)?.focus();
  },

  setEffects(effects) {
    store.update((s) => { s.effects = effects; });
    document.documentElement.dataset.effects = effects;
    render({ keepFocus: true });
  },

  setAutoUpdate(on) {
    store.update((s) => { s.autoUpdate = on; });
    if (on) autoUpdate();
  },

  async saveBackup() {
    const json = JSON.stringify(store.exportBackup(), null, 2);
    const name = `utr-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (native.inApp) {
      toast(t(await native.save(name, json) ? 'settings.backup.saved' : 'settings.backup.notSaved'));
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const link = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    toast(t('settings.backup.saved'));
  },

  async restoreBackup(file) {
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('too-large');
      const data = JSON.parse(await file.text());
      if (!store.isBackup(data)) throw new Error('not-a-backup');
      const { ok } = await confirmDialog({ heading: t('confirm.restore.title'), text: t('confirm.restore.text'), confirm: t('settings.backup.import'), cancel: t('action.close') });
      if (!ok) return;
      store.importBackup(data);
      document.documentElement.dataset.effects = store.state.effects;
      app.setLanguage(store.state.lang || language());
      toast(t('settings.backup.restored'));
    } catch {
      toast(t('settings.backup.bad'));
    }
  },

  async eraseEverything() {
    const { ok } = await confirmDialog({ heading: t('confirm.reset.title'), text: t('confirm.reset.text'), confirm: t('settings.reset.button'), danger: true });
    if (!ok) return;
    toast(t('toast.erasing'));
    if (platform.canInstall) await installer.removeEverything();
    store.eraseAll();
    location.hash = '#/';
    location.reload();
  },
};

/* The Android app ---------------------------------------------------------- */

app.native = native;

function askAge() {
  if (!native.askAge || document.getElementById('age-dialog')) return;
  const dialog = ageDialog({
    onAnswer: (year) => native.setAge(year),
    onLanguage: (lang) => { document.getElementById('age-dialog')?.close(); app.setLanguage(lang); },
  });
  dialog.addEventListener('unanswered', () => askAge());
}

function nativeChanged() {
  player.adsChanged();
  askAge();
  if (viewPage === 'settings' && !player.currentId) render({ keepFocus: true });
}

/* Rendering ---------------------------------------------------------------- */

function renderShell() {
  const nav = h('nav', { class: 'nav', 'aria-label': t('nav.label') }, PAGES.map(([hash, key, glyph]) => h('a', { href: `#/${hash}`, data: { page: hash } },
    icon(glyph), h('span', { text: t(`nav.${key}`) }), key === 'downloads' ? h('b', { class: 'badge', hidden: true }) : null)));
  const other = language() === 'ar' ? 'en' : 'ar';
  const header = h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/' }, h('img', { src: app.logo(), alt: t('brand.alt') })),
    nav,
    h('div', { class: 'tools' },
      app.installPrompt && h('button', { type: 'button', class: 'btn btn-install', onclick: () => app.install() }, icon('download'), h('span', { text: t('settings.install.button') })),
      h('button', { type: 'button', class: 'btn btn-lang', lang: other, 'aria-label': t('lang.switchLabel'), text: t('lang.switch'), data: { focus: 'lang' }, onclick: () => app.setLanguage(other) })));
  const main = document.getElementById('main') || h('main', { id: 'main', tabindex: '-1' });
  const skip = h('button', { type: 'button', class: 'skip', text: t('skip'), onclick: () => main.focus() });
  root.replaceChildren(skip, header, h('div', { class: 'banners', id: 'banners', role: 'status' }), main);
  renderBanners();
  updateNav();
}

function renderBanners() {
  const host = document.getElementById('banners');
  if (!host) return;
  const items = [];
  if (platform.preview) items.push(h('p', { class: 'banner', text: t('banner.preview') }));
  else if (!navigator.onLine) items.push(h('p', { class: 'banner banner-offline', text: t('banner.offline') }));
  if (shellReload) {
    items.push(h('p', { class: 'banner banner-update' }, h('span', { text: t('banner.update') }),
      h('button', { type: 'button', class: 'btn btn-solid', text: t('action.reload'), onclick: shellReload })));
  }
  host.replaceChildren(...items);
}

function updateNav() {
  const { page } = parseRoute();
  const current = page === 'game' ? '' : page === 'play' ? lastPage : page;
  for (const link of document.querySelectorAll('.nav a')) {
    if (link.dataset.page === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const badge = document.querySelector('.nav .badge');
  if (!badge || app.status !== 'ready') return;
  const pending = app.models().filter((m) => m.job || m.status === 'update').length;
  badge.hidden = pending === 0;
  badge.textContent = number(pending);
}

function setTitle() {
  const { page } = parseRoute();
  const studio = t('brand.alt');
  if (page === 'library' || page === 'downloads' || page === 'settings') document.title = `${t(`nav.${page}`)} | ${studio}`;
  else if ((page === 'game' || page === 'play') && app.model(app.selectedId())) document.title = `${pick(app.model(app.selectedId()).info.title)} | ${studio}`;
  else document.title = studio;
}

function render({ keepFocus = false } = {}) {
  const { page, id } = parseRoute();
  if (id && app.model(id) && store.state.selected !== id) store.update((s) => { s.selected = id; });
  const main = document.getElementById('main');
  const target = page === 'game' ? '' : page === 'play' ? lastPage : page;
  const focused = keepFocus || viewPage === target ? document.activeElement?.dataset?.focus : null;
  const builders = { '': homeView, library: libraryView, downloads: downloadsView, settings: settingsView };
  view = builders[target](app);
  main.replaceChildren(view.el);
  view.mounted?.();
  if (viewPage !== target) { window.scrollTo(0, 0); main.scrollTop = 0; }
  viewPage = target;
  if (focused) main.querySelector(`[data-focus="${focused}"]`)?.focus();
  updateNav();
  setTitle();
}

/** Updates every element on screen that shows this game. */
function patch(id) {
  for (const el of document.querySelectorAll(`[data-sync="${CSS.escape(id)}"]`)) el.sync?.();
}

function refreshView(id) {
  view?.refresh?.();
  patch(id);
  updateNav();
}

/* Playing ------------------------------------------------------------------ */

async function openGame(id) {
  if (player.currentId === id || opening === id) return;
  const model = app.model(id);
  const back = () => { openedFromApp = false; location.replace(`#/game/${id}`); };
  if (!model || model.status === 'soon') { location.replace('#/'); return; }
  opening = id;
  try {
    if (model.status === 'online') {
      if (model.offline) { toast(t('note.offlineUnavailable')); back(); return; }
      await player.open(model.catalog || model.info, null);
    } else if (!model.record) {
      toast(t('toast.needDownload'));
      back();
    } else if (!(await installer.isComplete(id))) {
      toast(t('player.missing'));
      back();
    } else if (parseRoute().page === 'play') {
      await player.open(model.catalog || model.record.info, store.state.installed[id]);
    }
    // The address may have changed while the game was being prepared.
    if (parseRoute().page !== 'play') player.close();
  } finally {
    opening = null;
  }
}

function afterPlaying(id) {
  patch(id);
  updateNav();
  autoUpdate();
  document.querySelector('.core')?.focus({ preventScroll: true });
}

function exitGame() {
  const id = player.close();
  if (!id) return;
  const goBack = openedFromApp;
  openedFromApp = false;
  leftGame = id;
  if (goBack) history.back();
  else location.replace(`#/game/${id}`);
}

function route({ initial = false } = {}) {
  const { page, id } = parseRoute();
  closeDialogs();
  const playing = page === 'play';
  const closed = playing ? null : player.close() || leftGame;
  leftGame = null;
  if (!playing) lastPage = page === 'game' ? '' : page;
  // Opening or leaving a game keeps the page underneath as it was.
  const keep = viewPage === lastPage && view?.el.isConnected && app.status === 'ready';
  if (keep && (playing || closed)) {
    updateNav();
    setTitle();
    if (closed) { view.show?.(); view.refresh?.(); afterPlaying(closed); }
  } else render();
  if (playing && app.status === 'ready') openGame(id);
  else if (page === 'game' && !closed && !initial) view?.core?.focus({ preventScroll: true });
  if (wantsSearch && page === 'library') document.getElementById('search')?.focus();
  wantsSearch = false;
}

/* Updates and events ------------------------------------------------------- */

function autoUpdate() {
  if (!store.state.autoUpdate || !platform.canInstall || app.status !== 'ready') return;
  if (!platform.preview && (!navigator.onLine || navigator.connection?.saveData)) return;
  for (const model of app.models()) {
    if (model.status === 'update' && player.currentId !== model.id) installer.start(model.catalog);
  }
}

installer.on(({ type, id, updated }) => {
  if (type === 'progress') { patch(id); return; }
  if (type === 'done') {
    const model = app.model(id);
    if (model) toast(t(updated ? 'toast.updated' : 'toast.installed', { name: pick(model.info.title) }));
  }
  refreshView(id);
  if (type === 'done' && view?.core && app.selectedId() === id) {
    view.core.classList.remove('ignite');
    void view.core.offsetWidth;
    view.core.classList.add('ignite');
  }
});

/* Left and right move along the rail; a gamepad does the same. */
function step(direction) {
  const ids = app.models().map((m) => m.id);
  const next = ids[ids.indexOf(app.selectedId()) + direction];
  if (next) app.select(next);
  return next;
}

function onKeydown(event) {
  if (player.currentId || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
  const typing = event.target.matches?.('input, textarea, select');
  if (event.key === '/' && !typing) {
    event.preventDefault();
    if (viewPage === 'library') document.getElementById('search')?.focus();
    else {
      wantsSearch = true;
      app.go('#/library');
    }
    return;
  }
  if (typing || viewPage !== '' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  if (event.target.closest?.('.nav, .tools, .stage-secondary')) return;
  const forward = (event.key === 'ArrowRight') !== (language() === 'ar');
  const onCell = event.target.classList?.contains('cell');
  const id = step(forward ? 1 : -1);
  if (id) { event.preventDefault(); if (onCell) view.focusCell(id); }
}

function watchGamepads() {
  let pressed = new Set();
  let polling = false;
  const poll = () => {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (!pad) { polling = false; return; }
    const now = new Set(pad.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0));
    if (pad.axes[0] < -0.6) now.add(14);
    if (pad.axes[0] > 0.6) now.add(15);
    const fresh = [...now].filter((i) => !pressed.has(i));
    pressed = now;
    // While a game is open the controller belongs to the game.
    if (!player.currentId && !document.hidden) {
      for (const i of fresh) {
        const dialog = document.querySelector('dialog[open]');
        if (i === 1) { if (dialog) dialog.close('cancel'); else if (viewPage !== '') app.go('#/'); }
        else if (i === 0) {
          const focused = document.activeElement;
          if (focused && focused !== document.body && focused.id !== 'main') focused.click();
          else view?.core?.click();
        } else if (!dialog && (i === 4 || i === 5)) {
          const at = PAGES.findIndex(([hash]) => hash === viewPage);
          const [hash] = PAGES[(at + (i === 5 ? 1 : PAGES.length - 1)) % PAGES.length];
          app.go(`#/${hash}`);
        } else if (!dialog && (i === 14 || i === 15) && viewPage === '') {
          if (step((i === 15) !== (language() === 'ar') ? 1 : -1)) view.core.focus();
        }
      }
    }
    requestAnimationFrame(poll);
  };
  addEventListener('gamepadconnected', () => { if (!polling) { polling = true; requestAnimationFrame(poll); } });
}

async function start() {
  const requested = new URLSearchParams(location.search).get('lang');
  setLanguage(requested || store.state.lang || (navigator.language?.startsWith('ar') ? 'ar' : 'en'));
  if (requested) store.update((s) => { s.lang = language(); });
  document.documentElement.dataset.effects = store.state.effects;

  platform.init({
    onShellUpdate: (reload) => { shellReload = reload; renderBanners(); },
    onUnavailable: () => { if (app.status === 'ready') render(); },
  });

  renderShell();
  render();

  addEventListener('hashchange', () => route());
  addEventListener('keydown', onKeydown);
  addEventListener('online', async () => {
    renderBanners();
    await app.refresh();
    for (const job of installer.jobs()) {
      if (job.status === 'error' && job.error === 'offline') installer.resume(job.id, app.model(job.id)?.catalog);
    }
    render({ keepFocus: true });
    autoUpdate();
  });
  addEventListener('offline', () => { renderBanners(); render({ keepFocus: true }); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - checkedAt > RECHECK_AFTER) app.refresh();
  });
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    app.installPrompt = event;
    renderShell();
    render({ keepFocus: true });
  });
  addEventListener('appinstalled', () => { app.installPrompt = null; renderShell(); render(); });
  store.onExternalChange(() => { if (!player.currentId) render({ keepFocus: true }); });
  watchGamepads();

  native.start();
  app.studio = await platform.loadStudio();
  try {
    const { catalog, stale } = await platform.loadCatalog();
    app.catalog = catalog;
    app.status = 'ready';
    if (!stale) checkedAt = Date.now();
  } catch (error) {
    console.warn(error);
    app.status = 'error';
  }
  await Promise.race([platform.ready, new Promise((resolve) => setTimeout(resolve, 3000))]);
  if (platform.canInstall && app.catalog) await installer.reconcile(app.catalog).catch(console.warn);
  render();
  document.documentElement.dataset.ready = 'true';
  route({ initial: true });
  autoUpdate();
}

start();
