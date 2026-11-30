/* The four pages: Home, Library, Downloads and Settings. */
import { h, icon, cover } from './dom.js';
import { t, pick, size, number, duration, date, language } from './i18n.js';
import { chargeCore, gameCell, title, stateText } from './ui.js';
import { store } from './store.js';
import { platform } from './platform.js';

const button = (label, glyph, onclick, extra = {}) => h('button', { type: 'button', class: 'btn', onclick, ...extra },
  glyph && icon(glyph), h('span', { text: label }));

export function facts(model, full = false) {
  const { info, stat, record, catalog } = model;
  const rows = [
    [t('fact.genre'), pick(info.genre)],
    [t('fact.size'), info.size && model.status !== 'soon' ? size(record?.size ?? info.size) : ''],
    [t('fact.version'), model.status !== 'soon' ? record?.version ?? info.version : ''],
    [pick(info.scoreLabel) || t('fact.score'), Number.isFinite(stat.best) ? number(stat.best) : ''],
    [t('fact.played'), stat.seconds ? duration(stat.seconds) : ''],
  ];
  if (full) {
    rows.push(
      [t('fact.released'), catalog?.released ? date(catalog.released) : ''],
      [t('fact.installed'), record ? date(record.installedAt) : ''],
      [t('fact.lastPlayed'), stat.lastPlayed ? date(stat.lastPlayed) : ''],
      [t('fact.files'), record ? number(record.files.length) : ''],
    );
  }
  return rows.filter(([, value]) => value).map(([label, value]) => h('div', {}, h('dt', { text: label }), h('dd', {}, h('bdi', { text: value }))));
}

function message(heading, text, action) {
  return h('section', { class: 'message' },
    h('img', { src: platform.preview ? window.UTR_PREVIEW.mark : 'assets/brand/mark.svg', alt: '' }),
    h('h1', { text: heading }), text && h('p', { text }), action);
}

function statusView(app) {
  if (app.status === 'loading') return message(t('load.title'));
  if (app.status === 'error') return message(t('load.fail.title'), t('load.fail.text'), button(t('action.retry'), 'refresh', () => app.refresh({ manual: true }), { class: 'btn btn-solid' }));
  if (!app.models().length) return message(t('home.empty.title'), t('home.empty.text'));
  return null;
}

export function homeView(app) {
  const blocked = statusView(app);
  if (blocked) return { el: blocked };

  const current = () => app.model(app.selectedId());
  const act = (action) => app.act(action, app.selectedId());
  const art = h('div', { class: 'stage-art', 'aria-hidden': 'true' });
  const heading = h('h1', { class: 'stage-title', id: 'stage-title' });
  const tagline = h('p', { class: 'stage-tagline' });
  const list = h('dl', { class: 'facts' });
  const note = h('p', { class: 'stage-note', role: 'status' });
  const core = chargeCore(current, act);

  const details = button(t('action.details'), 'info', () => app.details(app.selectedId()), { class: 'btn btn-details', title: t('action.details'), data: { focus: 'details' } });
  const favorite = h('button', { type: 'button', class: 'btn btn-icon', data: { focus: 'favorite' }, onclick: () => app.favorite(app.selectedId()) }, icon('heart'));
  const share = h('button', { type: 'button', class: 'btn btn-icon', 'aria-label': t('action.share'), title: t('action.share'), data: { focus: 'share' }, onclick: () => app.share(app.selectedId()) }, icon('share'));
  const playCurrent = button(t('action.playCurrent'), 'play', () => act('play'), { data: { focus: 'play-current' } });
  const cancel = button(t('action.cancel'), 'close', () => app.cancel(app.selectedId()), { data: { focus: 'cancel' } });

  const stage = h('section', { class: 'stage', 'aria-labelledby': 'stage-title' }, art,
    h('div', { class: 'stage-info' }, heading, tagline, list,
      h('div', { class: 'stage-actions' }, core, h('div', { class: 'stage-secondary' }, playCurrent, cancel, h('div', { class: 'stage-tools' }, details, favorite, share))),
      note));

  stage.sync = () => {
    const model = current();
    if (!model) return;
    heading.textContent = title(model);
    tagline.textContent = pick(model.info.tagline);
    tagline.hidden = !tagline.textContent;
    list.replaceChildren(...facts(model));

    const label = t(model.favorite ? 'action.unfavorite' : 'action.favorite');
    favorite.setAttribute('aria-pressed', String(model.favorite));
    favorite.setAttribute('aria-label', label);
    favorite.title = label;

    const hadFocus = document.activeElement;
    playCurrent.hidden = !(model.record && !model.record.broken && platform.canInstall && ['update', 'queued', 'downloading', 'paused', 'error'].includes(model.status));
    cancel.hidden = !model.job;
    if ((hadFocus === cancel && cancel.hidden) || (hadFocus === playCurrent && playCurrent.hidden)) core.focus();

    let text = '';
    if (model.status === 'error') text = t(`error.${model.job.error}`);
    else if (model.status === 'broken') text = t('note.broken');
    else if (model.offline && ['available', 'update', 'online'].includes(model.status)) text = t('note.offlineUnavailable');
    else if (model.status === 'online') text = t('note.online');
    else if (model.status === 'update') text = t('note.update', { size: size(model.downloadSize) });
    else if (model.record && !model.catalog) text = t('note.removed');
    note.textContent = text;
    note.classList.toggle('is-error', ['error', 'broken'].includes(model.status));
  };

  const rail = h('div', { class: 'rail', role: 'group', 'aria-label': t('home.rail') },
    app.models().map((m) => gameCell(() => app.model(m.id), { onSelect: (id) => app.select(id) })));

  let shown = null;
  const show = (reveal = false) => {
    const model = current();
    if (!model) return;
    if (shown !== model.id) {
      art.replaceChildren(cover(platform.coverSources(model.catalog, model.record)));
      stage.classList.remove('swap');
      void stage.offsetWidth;
      if (shown) stage.classList.add('swap');
      shown = model.id;
    }
    stage.style.setProperty('--accent', model.info.accent || '#7c5cff');
    stage.dataset.sync = model.id;
    core.sync();
    stage.sync();
    for (const cell of rail.children) {
      const active = cell.dataset.game === model.id;
      cell.setAttribute('aria-current', String(active));
      // Move only the rail, never the page.
      if (active && reveal) {
        const box = cell.getBoundingClientRect();
        const frame = rail.getBoundingClientRect();
        const margin = 24;
        if (box.left < frame.left + margin) rail.scrollBy({ left: box.left - frame.left - margin, behavior: 'smooth' });
        else if (box.right > frame.right - margin) rail.scrollBy({ left: box.right - frame.right + margin, behavior: 'smooth' });
      }
    }
  };

  const el = h('div', { class: 'home' }, stage, h('div', { class: 'rail-wrap' }, rail));
  show();
  return {
    el,
    show,
    mounted: () => show(true),
    core,
    focusCell: (id) => rail.querySelector(`[data-game="${id}"]`)?.focus({ preventScroll: true }),
  };
}

/* Library ------------------------------------------------------------------ */

const library = { query: '', filter: 'all' };

/* Treats common Arabic spelling variants as the same letter when searching. */
const fold = (text) => String(text).toLowerCase().normalize('NFKD')
  .replace(/[̀-ًͯ-ٰٟـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

const FILTERS = {
  all: () => true,
  installed: (m) => Boolean(m.record),
  updates: (m) => m.status === 'update',
  favorites: (m) => m.favorite,
};

export function libraryView(app) {
  const blocked = statusView(app);
  if (blocked) return { el: blocked };

  const grid = h('div', { class: 'grid' });
  const empty = h('p', { class: 'empty' });
  const search = h('input', { type: 'search', id: 'search', placeholder: t('library.search'), 'aria-label': t('library.search'), autocomplete: 'off', data: { focus: 'search' } });
  search.value = library.query;
  const filters = h('div', { class: 'segmented', role: 'group', 'aria-label': t('library.filter') },
    Object.keys(FILTERS).map((key) => h('button', {
      type: 'button', text: t(`filter.${key}`), data: { filter: key, focus: `filter-${key}` },
      onclick: () => { library.filter = key; apply(); },
    })));

  function apply() {
    const words = fold(library.query).split(/\s+/).filter(Boolean);
    const found = app.models().filter(FILTERS[library.filter]).filter((m) => {
      const haystack = fold(['title', 'tagline', 'genre'].flatMap((f) => Object.values(typeof m.info[f] === 'string' ? [m.info[f]] : m.info[f] || {})).join(' '));
      return words.every((w) => haystack.includes(w));
    });
    const focused = document.activeElement?.dataset?.focus;
    grid.replaceChildren(...found.map((m) => gameCell(() => app.model(m.id), { large: true, onSelect: (id) => app.go(`#/game/${id}`) })));
    if (focused?.startsWith('cell-')) grid.querySelector(`[data-focus="${focused}"]`)?.focus();
    empty.hidden = found.length > 0;
    empty.textContent = t(words.length ? 'library.none.search' : `library.none.${library.filter === 'all' ? 'search' : library.filter}`);
    for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.filter === library.filter));
  }
  search.addEventListener('input', () => { library.query = search.value; apply(); });
  apply();

  return {
    el: h('div', { class: 'page page-wide' },
      h('header', { class: 'page-head' }, h('h1', { text: t('library.title') }),
        h('label', { class: 'search' }, icon('search'), search)),
      filters, grid, empty),
    refresh: apply,
  };
}

/* Downloads ---------------------------------------------------------------- */

function row(app, id, actions) {
  const get = () => app.model(id);
  const model = get();
  const status = h('p', { class: 'row-status' });
  const bar = h('progress', { max: '1' });
  const el = h('li', { class: 'row', data: { sync: id } },
    h('a', { class: 'row-art', href: `#/game/${id}`, tabindex: '-1', 'aria-hidden': 'true' }, cover(platform.coverSources(model.catalog, model.record))),
    h('div', { class: 'row-main' }, h('h3', {}, h('a', { href: `#/game/${id}`, text: title(model), data: { focus: `row-${id}` } })), status, bar),
    h('div', { class: 'row-actions' }, actions));
  el.sync = () => {
    const now = get();
    if (!now) return;
    el.dataset.state = now.status;
    bar.hidden = !now.job;
    bar.value = now.progress;
    bar.setAttribute('aria-label', title(now));
    if (now.job) {
      status.textContent = now.status === 'error' ? t(`error.${now.job.error}`)
        : `${stateText(now)} (${t('downloads.progress', { done: size(now.job.received), total: size(now.job.total) })})`;
    } else if (now.status === 'update') {
      status.textContent = t('note.update', { size: size(now.downloadSize) });
    } else {
      status.replaceChildren(
        h('span', { text: size(now.record?.size ?? now.info.size) }),
        h('span', {}, `${t('fact.version')} `, h('bdi', { text: now.record?.version ?? now.info.version })));
    }
  };
  el.sync();
  return el;
}

const iconButton = (label, glyph, onclick, key) => h('button', { type: 'button', class: 'btn btn-icon', 'aria-label': label, title: label, onclick, data: { focus: key } }, icon(glyph));

export function downloadsView(app) {
  const blocked = app.status === 'loading' ? statusView(app) : null;
  if (blocked) return { el: blocked };
  const body = h('div', { class: 'sections' });
  const storageText = h('p', {});
  const meter = h('div', { class: 'storage-meter', 'aria-hidden': 'true' }, h('i'));

  async function measure() {
    const used = Object.values(store.state.installed).reduce((sum, r) => sum + r.size, 0);
    const estimate = platform.preview ? null : await platform.storageEstimate();
    if (estimate?.quota) {
      const free = Math.max(0, estimate.quota - (estimate.usage || 0));
      storageText.textContent = t('downloads.used', { games: size(used), free: size(free) });
      meter.hidden = false;
      meter.firstChild.style.inlineSize = `${Math.max(used ? 1 : 0, (used / (used + free)) * 100)}%`;
    } else {
      storageText.textContent = t('downloads.usedOnly', { games: size(used) });
      meter.hidden = true;
    }
  }

  function render() {
    const models = app.models();
    const active = models.filter((m) => m.job);
    const updates = models.filter((m) => m.status === 'update');
    const installed = models.filter((m) => m.record && !m.job && m.status !== 'update');
    const focused = document.activeElement?.dataset?.focus;
    const section = (heading, rows, idle, extra) => h('section', {},
      h('div', { class: 'section-head' }, h('h2', { text: heading }), extra),
      rows.length ? h('ul', { class: 'rows' }, rows) : h('p', { class: 'empty', text: idle }));

    const activeRows = active.map((m) => row(app, m.id, [
      ['queued', 'downloading'].includes(m.status)
        ? iconButton(t('action.pause'), 'pause', () => app.act('pause', m.id), `toggle-${m.id}`)
        : iconButton(t(m.status === 'error' ? 'action.retry' : 'action.resume'), m.status === 'error' ? 'refresh' : 'download', () => app.act('resume', m.id), `toggle-${m.id}`),
      iconButton(t('action.cancel'), 'close', () => app.cancel(m.id), `cancel-${m.id}`),
    ]));
    const updateRows = updates.map((m) => row(app, m.id, [
      button(t('action.update'), 'refresh', () => app.act('install', m.id), { class: 'btn btn-update', data: { focus: `update-${m.id}` } }),
    ]));
    const deviceRows = installed.map((m) => row(app, m.id, [
      m.status === 'broken'
        ? button(t('core.repair'), 'wrench', () => app.act('repair', m.id), { data: { focus: `play-${m.id}` } })
        : button(t('action.play'), 'play', () => app.act('play', m.id), { data: { focus: `play-${m.id}` } }),
      iconButton(t('action.uninstall'), 'trash', () => app.uninstall(m.id), `remove-${m.id}`),
    ]));

    body.replaceChildren(
      section(t('downloads.active'), activeRows, t('downloads.idle')),
      updates.length ? section(t('downloads.updates'), updateRows, '', updates.length > 1 && button(t('action.updateAll'), 'refresh', () => updates.forEach((m) => app.act('install', m.id)), { class: 'btn btn-update', data: { focus: 'update-all' } })) : '',
      section(t('downloads.device'), deviceRows, t('downloads.empty')),
      !deviceRows.length && !activeRows.length && !updateRows.length ? h('p', {}, h('a', { class: 'btn btn-solid', href: '#/library', text: t('downloads.browse') })) : '');
    if (focused) {
      const target = body.querySelector(`[data-focus="${focused}"]`) || body.querySelector(`[data-focus="row-${focused.replace(/^\w+-/, '')}"]`);
      target?.focus();
    }
    measure();
  }
  render();

  return {
    el: h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('h1', { text: t('downloads.title') }),
        button(t('action.check'), 'refresh', () => app.refresh({ manual: true }), { data: { focus: 'check' } })),
      h('section', { class: 'storage', 'aria-label': t('downloads.storage') }, storageText, meter),
      body),
    refresh: render,
  };
}

/* Settings ----------------------------------------------------------------- */

function setting(label, hint, control) {
  return h('div', { class: 'setting' }, h('div', {}, h('h2', { text: label }), hint && h('p', { text: hint })), h('div', { class: 'setting-control' }, control));
}

function segmented(name, options, value, onChange) {
  return h('div', { class: 'segmented', role: 'group', 'aria-label': name },
    options.map(([key, label, lang]) => h('button', {
      type: 'button', text: label, lang, 'aria-pressed': String(key === value), data: { focus: `${name}-${key}` },
      onclick: () => onChange(key),
    })));
}

export function settingsView(app) {
  const { effects, autoUpdate } = store.state;
  const auto = h('input', { type: 'checkbox', role: 'switch', class: 'switch', 'aria-label': t('settings.auto'), data: { focus: 'auto' } });
  auto.checked = autoUpdate;
  auto.addEventListener('change', () => app.setAutoUpdate(auto.checked));

  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const install = standalone ? null : app.installPrompt
    ? button(t('settings.install.button'), 'download', () => app.install(), { class: 'btn btn-solid', data: { focus: 'install' } })
    : null;
  const installHint = standalone ? t('settings.install.done') : app.installPrompt ? t('settings.install.hint') : t(ios ? 'settings.install.ios' : 'settings.install.other');

  const protectHint = h('p', { text: t('settings.protect.hint') });
  const protect = button(t('settings.protect.button'), 'check', async () => {
    const ok = await platform.requestPersistence();
    protectHint.textContent = t(ok ? 'settings.protect.on' : 'settings.protect.no');
    protect.hidden = ok;
  }, { data: { focus: 'protect' } });
  platform.isPersisted().then((on) => { if (on) { protect.hidden = true; protectHint.textContent = t('settings.protect.on'); } });

  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  file.addEventListener('change', () => { if (file.files[0]) app.restoreBackup(file.files[0]); file.value = ''; });

  const { studio } = app;
  const links = [];
  if (!platform.preview) {
    links.push(h('a', { href: 'privacy.html', text: t('settings.privacy') }), h('a', { href: 'terms.html', text: t('settings.terms') }));
  }
  if (studio.contactEmail) links.push(h('a', { href: `mailto:${studio.contactEmail}`, text: t('settings.contact') }));
  if (/^https:\/\//.test(studio.website || '')) links.push(h('a', { href: studio.website, target: '_blank', rel: 'noopener', text: new URL(studio.website).hostname }));

  return {
    el: h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('h1', { text: t('settings.title') })),
      setting(t('settings.language'), t('settings.language.hint'),
        segmented('language', [['ar', 'العربية', 'ar'], ['en', 'English', 'en']], language(), (v) => app.setLanguage(v))),
      setting(t('settings.effects'), t('settings.effects.hint'),
        segmented('effects', [['full', t('settings.effects.full')], ['calm', t('settings.effects.calm')]], effects, (v) => app.setEffects(v))),
      platform.canInstall && setting(t('settings.auto'), t('settings.auto.hint'), auto),
      app.native.privacyOptions && setting(t('settings.adPrivacy'), t('settings.adPrivacy.hint'),
        button(t('settings.adPrivacy.button'), 'sliders', () => app.native.showPrivacy(), { data: { focus: 'ad-privacy' } })),
      !platform.preview && !app.native.inApp && setting(t('settings.install'), installHint, install),
      platform.canInstall && !platform.preview && !app.native.inApp && h('div', { class: 'setting' }, h('div', {}, h('h2', { text: t('settings.protect') }), protectHint), h('div', { class: 'setting-control' }, protect)),
      !platform.preview && setting(t('settings.backup'), t('settings.backup.hint'), [
        button(t('settings.backup.export'), 'download', () => app.saveBackup(), { data: { focus: 'export' } }),
        button(t('settings.backup.import'), 'restart', () => file.click(), { data: { focus: 'import' } }), file]),
      setting(t('settings.reset'), t('settings.reset.hint'),
        button(t('settings.reset.button'), 'trash', () => app.eraseEverything(), { class: 'btn btn-danger', data: { focus: 'erase' } })),
      h('footer', { class: 'about' },
        h('img', { src: app.logo(), alt: t('brand.alt') }),
        h('p', { text: t('settings.about.version', { version: app.version }) }),
        studio.owner && h('p', {}, h('bdi', { text: `© ${new Date().getFullYear()} ${studio.owner}` })),
        links.length > 0 && h('p', { class: 'about-links' }, links))),
  };
}
