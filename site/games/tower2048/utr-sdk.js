/* UTR Games game SDK (optional).
 * Add <script src="utr-sdk.js"></script> to your game. It works inside the
 * launcher and when the game is opened on its own.
 *
 *   UTR.lang              'en' or 'ar', the player's launcher language
 *   UTR.ready()           hide the launcher's loading screen
 *   UTR.score(number)     report a score; the launcher keeps the best one
 *   UTR.save(key, value)  store progress on this device
 *   UTR.load(key, fallback)
 *   UTR.onPause(fn) / UTR.onResume(fn)
 *   UTR.exit()            close the game and return to the launcher
 *
 * Rewarded ads (Android app only; elsewhere canReward() stays false):
 *   UTR.onRewardChange(fn)  fn(true) when an ad can be offered: show your button
 *   UTR.reward()            call it from that button's tap; resolves true if the
 *                           player watched and earned the reward
 *
 * `node tools/build.mjs` keeps every copy of this file up to date.
 */
(() => {
  'use strict';
  const boot = window.UTR_BOOT || Object.fromEntries(new URLSearchParams(location.search));
  const folder = location.pathname.split('/').filter(Boolean).slice(-2, -1)[0];
  const gameId = boot.game || folder || 'game';
  const wanted = boot.lang || document.documentElement.lang || navigator.language || 'en';
  const lang = String(wanted).toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const embedded = window.parent !== window;
  const host = boot.host && boot.host !== 'null' ? boot.host : '*';
  const handlers = { pause: new Set(), resume: new Set() };
  const key = (name) => `utr:save:${gameId}:${name}`;

  const post = (type, extra) => {
    if (embedded) window.parent.postMessage({ utr: 1, type, ...extra }, host);
  };
  const emit = (type) => handlers[type]?.forEach((fn) => fn());
  let canReward = false;
  let requests = 0;
  const offers = new Set();
  const waiting = new Map();

  addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.utr !== 1) return;
    if (host !== '*' && event.origin !== host) return;
    const { type, id } = event.data;
    if (type === 'ads') {
      canReward = Boolean(event.data.canReward);
      offers.forEach((fn) => fn(canReward));
    } else if (type === 'reward-result') {
      waiting.get(id)?.(event.data.earned === true);
      waiting.delete(id);
    } else emit(type);
  });
  document.addEventListener('visibilitychange', () => emit(document.hidden ? 'pause' : 'resume'));

  window.UTR = Object.freeze({
    gameId,
    lang,
    embedded,
    ready: () => post('ready'),
    exit: () => post('exit'),
    score(value) {
      if (Number.isFinite(value)) post('score', { value });
    },
    save(name, value) {
      try { localStorage.setItem(key(name), JSON.stringify(value)); } catch { /* storage blocked */ }
    },
    load(name, fallback) {
      try {
        const raw = localStorage.getItem(key(name));
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    onPause: (fn) => handlers.pause.add(fn),
    onResume: (fn) => handlers.resume.add(fn),
    canReward: () => canReward,
    onRewardChange(fn) {
      offers.add(fn);
      fn(canReward);
    },
    reward() {
      // Ads must be the player's choice, so a request needs a real tap or key press.
      if (!canReward || (navigator.userActivation && !navigator.userActivation.isActive)) return Promise.resolve(false);
      return new Promise((resolve) => {
        const id = ++requests;
        waiting.set(id, resolve);
        post('reward', { id });
      });
    },
  });
  post('hello');
})();
