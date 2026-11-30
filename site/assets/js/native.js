/* The Android app: rewarded ads, the age answer, sharing, backups and full screen.
 *
 * Inside the app the native side provides `window.UTRNative` and only listens to this page.
 * A normal web browser has no ads. The single-file preview shows a labelled stand-in. */
import { sampleAd } from './ui.js';

const GIVE_UP_AFTER = 10 * 60 * 1000;

export function createNative({ preview = false, bridge = window.UTRNative, onState = () => {} } = {}) {
  const state = { ready: false, askAge: false, privacy: false };
  const waiting = new Map();
  let requests = 0;
  let showing = false;

  const send = (type, extra = {}) => bridge?.postMessage(JSON.stringify({ type, ...extra }));

  /** Sends a request and resolves with the app's yes or no. */
  function ask(type, extra) {
    return new Promise((resolve) => {
      const id = ++requests;
      const timer = setTimeout(() => answer(id, false), GIVE_UP_AFTER);
      waiting.set(id, (ok) => { clearTimeout(timer); resolve(ok); });
      send(type, { id, ...extra });
    });
  }

  function answer(id, ok) {
    const resolve = waiting.get(id);
    waiting.delete(id);
    resolve?.(ok);
  }

  function receive(event) {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === 'state') {
      state.ready = Boolean(message.ready);
      state.askAge = Boolean(message.askAge);
      state.privacy = Boolean(message.privacy);
      onState();
    } else if (message.type === 'result') answer(message.id, message.ok === true);
  }

  return {
    inApp: Boolean(bridge),
    get canReward() { return !showing && (preview || (Boolean(bridge) && state.ready)); },
    get askAge() { return state.askAge; },
    get privacyOptions() { return state.privacy; },
    start() {
      if (!bridge) return;
      bridge.onmessage = receive;
      send('hello');
    },
    setAge(year) { state.askAge = false; send('age', { year }); },
    showPrivacy: () => send('privacy'),
    /** Shows one rewarded ad. Resolves true only if the player earned the reward. */
    async showRewarded() {
      if (!this.canReward) return false;
      showing = true;
      onState();
      try {
        return await (preview ? sampleAd() : ask('show'));
      } finally {
        showing = false;
        onState();
      }
    },
    immersive: (on) => send('immersive', { on }),
    share: (text) => send('share', { text }),
    save: (name, data) => ask('save', { name, data }),
  };
}
