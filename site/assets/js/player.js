/* The full-window game player: runs a game in a frame, keeps time and listens to the SDK. */
import { h, icon } from './dom.js';
import { store } from './store.js';
import { platform } from './platform.js';
import { t, pick, language } from './i18n.js';

const SANDBOX = 'allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox';

export function createPlayer({ onExit, native }) {
  let session = null;

  function flush() {
    if (!session || !session.seconds) return;
    const { id, seconds } = session;
    session.seconds = 0;
    store.addStat(id, (stat) => { stat.seconds += seconds; stat.lastPlayed = Date.now(); });
  }

  function tell(type, extra) {
    session?.frame?.contentWindow?.postMessage({ utr: 1, type, ...extra }, session.target.origin || '*');
  }

  const adsChanged = () => tell('ads', { canReward: native.canReward });

  /** The player tapped a "watch an ad" button inside the game. */
  async function reward(id) {
    const current = session;
    if (current.adShowing || !native.canReward) { tell('reward-result', { id, earned: false }); return; }
    current.adShowing = true;
    tell('pause');
    const earned = await native.showRewarded();
    if (session !== current) return;
    current.adShowing = false;
    tell('reward-result', { id, earned });
    if (!document.hidden) tell('resume');
    current.frame.focus();
  }

  function onMessage(event) {
    if (!session || event.source !== session.frame.contentWindow || event.data?.utr !== 1) return;
    if (session.target.origin && event.origin !== session.target.origin) return;
    const { type, value } = event.data;
    if (type === 'ready') session.loading.hidden = true;
    else if (type === 'exit') onExit();
    else if (type === 'hello') adsChanged();
    else if (type === 'reward' && Number.isInteger(event.data.id)) reward(event.data.id);
    else if (type === 'score' && Number.isFinite(value)) {
      store.addStat(session.id, (stat) => { stat.best = Number.isFinite(stat.best) ? Math.max(stat.best, value) : value; });
    }
  }

  const onVisibility = () => {
    if (document.hidden) { tell('pause'); flush(); } else if (!session.adShowing) tell('resume');
  };
  const onKey = (event) => {
    if (event.key === 'Escape' && !document.fullscreenElement && !session.adShowing) { event.preventDefault(); onExit(); }
  };

  function makeFrame(title) {
    // The game fills the window, so it may move keyboard focus to its own controls.
    const frame = h('iframe', { title, sandbox: SANDBOX, allow: 'fullscreen; autoplay; gamepad; screen-wake-lock; focus-without-user-activation' });
    frame.addEventListener('load', () => {
      if (!session || session.frame !== frame) return;
      setTimeout(() => {
        if (session?.frame !== frame) return;
        session.loading.hidden = true;
        // Focusing the frame again would take focus away from a control the game already chose.
        if (document.activeElement !== frame) frame.focus();
      }, 250);
    });
    if (session.target.srcdoc) frame.srcdoc = session.target.srcdoc;
    else frame.src = session.target.src;
    return frame;
  }

  const api = {
    adsChanged,

    get currentId() { return session?.id || null; },

    async open(game, record) {
      api.close();
      const target = await platform.launchTarget(game, record, language());
      const name = pick((record?.info || game).title);
      const loading = h('div', { class: 'player-loading', role: 'status' },
        h('img', { src: platform.preview ? window.UTR_PREVIEW.mark : 'assets/brand/mark.svg', alt: '' }),
        h('p', { text: t('player.loading', { name }) }));
      const stage = h('div', { class: 'player-stage' });
      const fullLabel = h('span', { text: t('player.fullscreen') });
      const full = h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else root.requestFullscreen?.().catch(() => {});
      } }, icon('expand'), fullLabel);
      // The app is already full screen.
      full.hidden = !document.fullscreenEnabled || native.inApp;
      const back = h('button', { type: 'button', class: 'btn btn-quiet player-back', onclick: onExit },
        icon('back', 'flip'), h('span', { text: t('player.back') }));
      const restart = h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => {
        loading.hidden = false;
        const old = session.frame;
        session.frame = makeFrame(name);
        old.replaceWith(session.frame);
      } }, icon('restart'), h('span', { text: t('player.restart') }));
      const root = h('div', { class: 'player', role: 'dialog', 'aria-modal': 'true', 'aria-label': name },
        h('header', { class: 'player-bar' }, back, h('h1', { text: name }), h('div', { class: 'player-tools' }, restart, full)),
        stage);
      const onFullscreen = () => {
        const on = Boolean(document.fullscreenElement);
        fullLabel.textContent = t(on ? 'player.exitFullscreen' : 'player.fullscreen');
        full.querySelector('svg').replaceWith(icon(on ? 'shrink' : 'expand'));
      };

      session = { id: game.id, target, root, loading, seconds: 0, frame: null, onFullscreen };
      session.frame = makeFrame(name);
      stage.append(session.frame, loading);
      document.body.append(root);
      document.getElementById('app').inert = true;
      document.documentElement.classList.add('playing');
      session.timer = setInterval(() => {
        if (document.hidden) return;
        session.seconds++;
        if (session.seconds >= 10) flush();
      }, 1000);
      addEventListener('message', onMessage);
      addEventListener('keydown', onKey);
      addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', onVisibility);
      document.addEventListener('fullscreenchange', onFullscreen);
      store.addStat(game.id, (stat) => { stat.plays++; stat.lastPlayed = Date.now(); });
      back.focus();
      native.immersive(true);
    },

    close() {
      if (!session) return null;
      const { id, root, timer, onFullscreen } = session;
      flush();
      clearInterval(timer);
      removeEventListener('message', onMessage);
      removeEventListener('keydown', onKey);
      removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreen);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      root.remove();
      session = null;
      native.immersive(false);
      document.getElementById('app').inert = false;
      document.documentElement.classList.remove('playing');
      return id;
    },
  };
  return api;
}
