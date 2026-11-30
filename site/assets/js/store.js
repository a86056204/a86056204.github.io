/* Everything the launcher remembers on this device. */

const KEY = 'utr:state';
const SAVE_PREFIX = 'utr:save:';

const defaults = () => ({
  version: 1,
  lang: null,
  effects: 'full',
  autoUpdate: true,
  selected: null,
  favorites: [],
  installed: {},
  pending: {},
  stats: {},
  catalog: null,
});

function storage() {
  try {
    window.localStorage.getItem(KEY);
    return window.localStorage;
  } catch {
    return null;
  }
}

const disk = storage();
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

function read() {
  try {
    const saved = JSON.parse(disk?.getItem(KEY) || 'null');
    return saved && saved.version === 1 ? { ...defaults(), ...saved } : defaults();
  } catch {
    return defaults();
  }
}

export const store = {
  state: read(),

  /** Applies a change and writes it to disk. Re-reads first so other tabs aren't overwritten. */
  update(change) {
    if (disk) this.state = read();
    change(this.state);
    try { disk?.setItem(KEY, JSON.stringify(this.state)); } catch { /* storage full or blocked */ }
  },

  reload() { if (disk) this.state = read(); },

  onExternalChange(listener) {
    addEventListener('storage', (event) => {
      if (event.key === KEY) { this.reload(); listener(); }
    });
  },

  stat(id) { return this.state.stats[id] || { seconds: 0, plays: 0, best: null, lastPlayed: null }; },

  addStat(id, change) {
    this.update((s) => {
      const stat = s.stats[id] || { seconds: 0, plays: 0, best: null, lastPlayed: null };
      change(stat);
      s.stats[id] = stat;
    });
  },

  saveKeys(id) {
    if (!disk) return [];
    const prefix = id ? `${SAVE_PREFIX}${id}:` : SAVE_PREFIX;
    return Array.from({ length: disk.length }, (_, i) => disk.key(i)).filter((k) => k.startsWith(prefix));
  },

  deleteSaves(id) {
    for (const key of this.saveKeys(id)) disk.removeItem(key);
    this.update((s) => { delete s.stats[id]; });
  },

  exportBackup() {
    const { favorites, stats, lang, effects, autoUpdate } = this.state;
    const saves = Object.fromEntries(this.saveKeys().map((k) => [k, disk.getItem(k)]));
    return { app: 'utr-games', format: 1, createdAt: new Date().toISOString(), favorites, stats, settings: { lang, effects, autoUpdate }, saves };
  },

  isBackup(data) {
    return isObject(data) && data.app === 'utr-games' && data.format === 1 && isObject(data.saves) && isObject(data.stats);
  },

  /** Throws when the data isn't a backup made by this app. */
  importBackup(data) {
    if (!this.isBackup(data)) throw new Error('not-a-backup');
    for (const [key, value] of Object.entries(data.saves)) {
      if (key.startsWith(SAVE_PREFIX) && typeof value === 'string') disk?.setItem(key, value);
    }
    this.update((s) => {
      const favorites = Array.isArray(data.favorites) ? data.favorites.filter((f) => typeof f === 'string') : [];
      s.favorites = [...new Set([...s.favorites, ...favorites])];
      for (const [id, stat] of Object.entries(data.stats)) {
        if (!isObject(stat)) continue;
        const mine = s.stats[id] || { seconds: 0, plays: 0, best: null, lastPlayed: null };
        const best = [mine.best, stat.best].filter(Number.isFinite);
        s.stats[id] = {
          seconds: Math.max(mine.seconds, Number(stat.seconds) || 0),
          plays: Math.max(mine.plays, Number(stat.plays) || 0),
          best: best.length ? Math.max(...best) : null,
          lastPlayed: Math.max(mine.lastPlayed || 0, Number(stat.lastPlayed) || 0) || null,
        };
      }
      const settings = isObject(data.settings) ? data.settings : {};
      if (['en', 'ar'].includes(settings.lang)) s.lang = settings.lang;
      if (['full', 'calm'].includes(settings.effects)) s.effects = settings.effects;
      if (typeof settings.autoUpdate === 'boolean') s.autoUpdate = settings.autoUpdate;
    });
  },

  eraseAll() {
    if (!disk) { this.state = defaults(); return; }
    const keys = Array.from({ length: disk.length }, (_, i) => disk.key(i)).filter((k) => k.startsWith('utr:'));
    for (const key of keys) disk.removeItem(key);
    this.state = defaults();
  },
};
