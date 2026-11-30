/* Reusable interface pieces: the charge core, game cells, dialogs and messages.
 * Components that change over time carry data-sync="<game id>" and a sync() method.
 */
import { h, s, icon, cover } from './dom.js';
import { t, pick, percent, size, number, language, yearText } from './i18n.js';
import { platform } from './platform.js';

const HEX = 'M100 8L188 59V165L100 216L12 165V59Z';
const HALO = 'M100 -6L200 52V172L100 230L0 172V52Z';
let uid = 0;

export const title = (model) => pick(model.info.title);

/** What the main button says and does in each state. */
export function describeCore(model) {
  const p = percent(model.progress);
  switch (model.status) {
    case 'installed': return { verb: t('core.play'), sub: model.offline ? t('core.offline') : '', icon: 'play', action: 'play' };
    case 'online': return { verb: t('core.playOnline'), sub: t('core.online'), icon: 'play', action: 'play', disabled: model.offline };
    case 'available': return { verb: t('core.download'), sub: size(model.catalog.size), icon: 'download', action: 'install', disabled: model.offline };
    case 'update': return { verb: t('core.update'), sub: size(model.downloadSize), icon: 'refresh', action: 'install', disabled: model.offline };
    case 'broken': return { verb: t('core.repair'), sub: '', icon: 'wrench', action: 'repair', disabled: model.offline || !model.catalog };
    case 'queued': return { verb: t('core.queued'), sub: p, icon: 'clock', action: 'pause' };
    case 'downloading': return { verb: t('core.pause'), sub: p, icon: 'pause', action: 'pause' };
    case 'paused': return { verb: t('core.resume'), sub: p, icon: 'download', action: 'resume' };
    case 'error': return { verb: t('core.retry'), sub: p, icon: 'refresh', action: 'resume' };
    default: return { verb: t('core.soon'), sub: '', icon: 'clock', action: null, disabled: true };
  }
}

/** The hexagonal main button. Its ring and fill show how charged (downloaded) the game is. */
export function chargeCore(getModel, onAction) {
  const clip = `core-clip-${++uid}`;
  const fill = s('rect', { class: 'core-charge', x: '0', y: '216', width: '200', height: '208', 'clip-path': `url(#${clip})` });
  const ring = s('path', { class: 'core-ring', d: HEX, pathLength: '100' });
  const art = s('svg', { viewBox: '0 0 200 224', 'aria-hidden': 'true', class: 'core-art' },
    s('clipPath', { id: clip }, s('path', { d: HEX })),
    s('path', { class: 'core-halo', d: HALO }), s('path', { class: 'core-plate', d: HEX }), fill, s('path', { class: 'core-track', d: HEX }), ring);
  const glyph = h('span', { class: 'core-glyph' });
  const verb = h('span', { class: 'core-verb' });
  const sub = h('span', { class: 'core-sub' });
  const button = h('button', { type: 'button', class: 'core', data: { focus: 'core' } }, art,
    h('span', { class: 'core-face' }, glyph, verb, sub));
  let shown = '';
  button.addEventListener('click', () => onAction(describeCore(getModel()).action));
  button.sync = () => {
    const model = getModel();
    if (!model) return;
    const view = describeCore(model);
    const progress = ['installed', 'online', 'update', 'broken'].includes(model.status) ? 1 : model.progress;
    button.dataset.state = model.status;
    button.dataset.sync = model.id;
    button.disabled = Boolean(view.disabled);
    ring.style.strokeDashoffset = String(100 - progress * 100);
    const filled = ['downloading', 'paused', 'queued', 'error'].includes(model.status) ? model.progress : 0;
    fill.style.transform = `translateY(${-208 * filled}px)`;
    if (shown !== view.icon) { glyph.replaceChildren(icon(view.icon)); shown = view.icon; }
    verb.textContent = view.verb;
    sub.textContent = view.sub;
    sub.hidden = !view.sub;
    button.setAttribute('aria-label', [view.verb, title(model), view.sub].filter(Boolean).join(' '));
  };
  button.sync();
  return button;
}

export function stateText(model) {
  if (['downloading', 'paused'].includes(model.status)) return `${t(`state.${model.status}`)} ${percent(model.progress)}`;
  const key = model.status === 'soon' ? 'comingSoon' : model.status;
  return t(`state.${key}`);
}

/** Five segments, like a battery gauge. */
function chargeMeter() {
  const bars = Array.from({ length: 5 }, () => h('i'));
  const meter = h('span', { class: 'charge', 'aria-hidden': 'true' }, bars);
  meter.set = (ratio) => bars.forEach((bar, i) => bar.classList.toggle('on', ratio * 5 >= i + 0.5));
  return meter;
}

export function gameCell(getModel, { onSelect, large = false }) {
  const model = getModel();
  const art = h('span', { class: 'cell-art' }, cover(platform.coverSources(model.catalog, model.record)));
  const name = h('span', { class: 'cell-name', text: title(model) });
  const genre = large ? h('span', { class: 'cell-genre', text: pick(model.info.genre) }) : null;
  const state = h('span', { class: 'cell-state' });
  const meter = chargeMeter();
  const button = h('button', {
    type: 'button', class: large ? 'cell cell-large' : 'cell', data: { sync: model.id, focus: `cell-${model.id}`, game: model.id },
    onclick: () => onSelect(model.id),
  }, h('span', { class: 'cell-node', 'aria-hidden': 'true' }), art, name, genre, state, meter);
  button.sync = () => {
    const now = getModel();
    if (!now) return;
    button.dataset.state = now.status;
    state.textContent = stateText(now);
    meter.set(['installed', 'update', 'broken'].includes(now.status) ? 1 : now.progress);
  };
  button.sync();
  return button;
}

let toastHost;
export function toast(message) {
  toastHost ||= document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  const item = h('p', { class: 'toast', text: message });
  toastHost.append(item);
  setTimeout(() => item.remove(), 4200);
}

function openDialog(dialog) {
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  // A click on the dimmed backdrop closes the dialog.
  dialog.addEventListener('pointerdown', (event) => { if (event.target === dialog) dialog.close('cancel'); });
  dialog.showModal();
  return dialog;
}

export const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close('cancel'));

/** A neutral age question: no default answer and no hint of any age limit. Asked once, in the app. */
export function ageDialog({ onAnswer, onLanguage }) {
  const thisYear = new Date().getFullYear();
  const select = h('select', { id: 'age-year' },
    h('option', { value: '', text: t('age.choose'), disabled: true, selected: true }),
    Array.from({ length: 100 }, (_, i) => h('option', { value: String(thisYear - i), text: yearText(thisYear - i) })));
  const go = h('button', { type: 'submit', class: 'btn btn-solid', text: t('age.continue'), disabled: true });
  select.addEventListener('change', () => { go.disabled = !select.value; });
  const other = language() === 'ar' ? 'en' : 'ar';
  let answered = false;
  const dialog = h('dialog', { class: 'dialog dialog-small', id: 'age-dialog', 'aria-labelledby': 'age-heading' },
    h('form', { method: 'dialog' },
      h('h2', { id: 'age-heading' }, h('label', { for: 'age-year', text: t('age.title') })),
      h('p', { text: t('age.text') }),
      select,
      h('div', { class: 'dialog-actions' },
        h('button', { type: 'button', class: 'btn', lang: other, text: t('lang.switch'), onclick: () => onLanguage(other) }),
        go)));
  dialog.querySelector('form').addEventListener('submit', () => {
    if (!select.value) return;
    answered = true;
    onAnswer(Number(select.value));
  });
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  // Anything else that closes it (the back button, a page change) just brings it back.
  dialog.addEventListener('close', () => { dialog.remove(); if (!answered) setTimeout(() => dialog.dispatchEvent(new Event('unanswered')), 0); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** The preview page's stand-in for a rewarded video. Real ads exist only in the Android app. */
export function sampleAd() {
  return new Promise((resolve) => {
    let left = 3;
    const claim = h('button', { class: 'btn btn-solid', value: 'ok', disabled: true });
    const label = () => { claim.textContent = left > 0 ? t('ad.wait', { n: number(left) }) : t('ad.claim'); claim.disabled = left > 0; };
    label();
    const timer = setInterval(() => { left--; label(); if (left <= 0) clearInterval(timer); }, 1000);
    const dialog = h('dialog', { class: 'dialog dialog-small', id: 'sample-ad', 'aria-labelledby': 'ad-heading' },
      h('form', { method: 'dialog' },
        h('h2', { id: 'ad-heading', text: t('ad.sample') }),
        h('p', { text: t('ad.sample.text') }),
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn', value: 'cancel', text: t('ad.skip') }), claim)));
    dialog.addEventListener('close', () => { clearInterval(timer); dialog.remove(); resolve(dialog.returnValue === 'ok'); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export function confirmDialog({ heading, text, confirm, cancel, checkbox, danger = false }) {
  return new Promise((resolve) => {
    const box = checkbox ? h('input', { type: 'checkbox', id: 'confirm-extra' }) : null;
    const dialog = h('dialog', { class: 'dialog dialog-small', 'aria-labelledby': 'confirm-heading' },
      h('form', { method: 'dialog' },
        h('h2', { id: 'confirm-heading', text: heading }),
        h('p', { text }),
        box && h('label', { class: 'check' }, box, h('span', { text: checkbox })),
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn', value: 'cancel', text: cancel || t('action.keep'), autofocus: true }),
          h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-solid'}`, value: 'ok', text: confirm }))));
    dialog.addEventListener('close', () => resolve({ ok: dialog.returnValue === 'ok', checked: Boolean(box?.checked) }));
    openDialog(dialog);
  });
}

export function detailsDialog(getModel, { facts, onVerify, onUninstall }) {
  const model = getModel();
  const section = (key, field) => (pick(field) ? [h('h3', { text: t(key) }), h('p', { text: pick(field) })] : []);
  const list = h('dl', { class: 'facts facts-table' });
  const tools = h('div', { class: 'dialog-actions' });
  const dialog = h('dialog', { class: 'dialog dialog-details', 'aria-labelledby': 'details-heading', data: { sync: model.id } },
    h('div', { class: 'dialog-cover' }, cover(platform.coverSources(model.catalog, model.record))),
    h('button', { type: 'button', class: 'btn btn-icon dialog-close', 'aria-label': t('action.close'), onclick: () => dialog.close() }, icon('close')),
    h('div', { class: 'dialog-body' },
      h('h2', { id: 'details-heading', text: title(model) }),
      section('details.about', model.info.description),
      section('details.controls', model.info.controls),
      section('details.new', model.info.whatsNew),
      list, tools));
  dialog.sync = () => {
    const now = getModel();
    if (!now) { dialog.close(); return; }
    list.replaceChildren(...facts(now, true));
    const installed = Boolean(now.record) && !now.job;
    tools.hidden = !installed;
    if (installed && !tools.childElementCount) {
      tools.append(
        h('button', { type: 'button', class: 'btn', onclick: () => onVerify(now.id) }, icon('check'), t('action.verify')),
        h('button', { type: 'button', class: 'btn btn-danger', onclick: () => onUninstall(now.id) }, icon('trash'), t('action.uninstall')));
    }
  };
  dialog.sync();
  return openDialog(dialog);
}

export const count = (value) => number(value);
