/* Rules for turning a game folder into a catalog entry.
 * Used by tools/build.mjs (Node) and tools/publisher.html (browser), so both
 * produce exactly the same catalog.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UTRCatalog = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
  const META_FILE = 'game.json';
  const IGNORED = [/^\./, /^thumbs\.db$/i, /^desktop\.ini$/i, /^__macosx$/i, /^node_modules$/i];
  const COVER_NAMES = ['cover.webp', 'cover.png', 'cover.jpg', 'cover.jpeg', 'cover.svg'];
  const TEXT_FIELDS = ['title', 'tagline', 'description', 'genre', 'controls', 'whatsNew', 'scoreLabel'];
  const STATUSES = ['available', 'coming-soon', 'hidden'];
  const LARGE_FILE = 25 * 1024 * 1024;

  const isIgnored = (path) => path.split('/').some((part) => IGNORED.some((rule) => rule.test(part)));
  const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

  function slugify(name) {
    return String(name)
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '');
  }

  function template(id, today) {
    const title = id.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    return {
      title: { en: title, ar: title },
      tagline: { en: '', ar: '' },
      description: { en: '', ar: '' },
      genre: { en: 'Arcade', ar: 'أركيد' },
      controls: { en: '', ar: '' },
      whatsNew: { en: 'First release.', ar: 'الإصدار الأول.' },
      version: '1.0.0',
      released: today,
      entry: 'index.html',
      accent: '#38E8FF',
      status: 'available',
    };
  }

  function cleanText(value) {
    if (typeof value === 'string') return value.trim() ? value.trim() : undefined;
    if (!value || typeof value !== 'object') return undefined;
    const out = {};
    for (const lang of ['en', 'ar']) {
      if (typeof value[lang] === 'string' && value[lang].trim()) out[lang] = value[lang].trim();
    }
    return Object.keys(out).length ? out : undefined;
  }

  function normalizeHost(url) {
    if (!url) return null;
    if (!/^https:\/\//i.test(url)) throw new Error('"hostedAt" must start with https://');
    return url.endsWith('/') ? url : `${url}/`;
  }

  /**
   * @param {object} input
   * @param {string} input.id      folder name
   * @param {object} input.meta    parsed game.json
   * @param {{path:string,size:number,sha256:string,text?:string}[]} input.files
   * @param {(text:string)=>Promise<string>} input.sha256  hex digest of a UTF-8 string
   */
  async function describeGame({ id, meta, files, sha256 }) {
    const errors = [];
    const warnings = [];
    if (!ID_PATTERN.test(id)) {
      errors.push(`Folder name "${id}" must use only a-z, 0-9 and "-" (max 40 characters).`);
    }
    if (!meta || typeof meta !== 'object') errors.push(`${META_FILE} must contain a JSON object.`);
    meta = meta || {};

    const status = meta.status || 'available';
    if (!STATUSES.includes(status)) errors.push(`"status" must be one of: ${STATUSES.join(', ')}.`);

    const list = files.filter((f) => f.path !== META_FILE && !isIgnored(f.path)).sort(byPath);
    const names = new Set(list.map((f) => f.path));
    const playable = status !== 'coming-soon';
    const entry = meta.entry || 'index.html';
    const cover = meta.cover || COVER_NAMES.find((n) => names.has(n)) || null;

    if (!cleanText(meta.title)) errors.push(`${META_FILE} needs a "title".`);
    if (playable && !names.has(entry)) errors.push(`Start file "${entry}" was not found in the game folder.`);
    if (meta.cover && !names.has(meta.cover)) errors.push(`Cover "${meta.cover}" was not found in the game folder.`);
    if (!cover) warnings.push('No cover image. Add cover.png, cover.jpg, cover.webp or cover.svg (16:9, e.g. 1600×900).');
    if (playable && !cleanText(meta.description)) warnings.push('No description yet.');

    for (const file of list) {
      if (/[?#%\\]/.test(file.path)) errors.push(`Rename "${file.path}": file names cannot contain ? # % or \\.`);
      if (file.size > LARGE_FILE) {
        warnings.push(`"${file.path}" is larger than 25 MB. Some hosts (Cloudflare Pages) reject it; use "hostedAt" or split the file.`);
      }
      // Unity's ".unityweb" files unpack themselves; ".br" and ".gz" need server headers the launcher can't add.
      if (/\.(br|gz)$/i.test(file.path)) {
        warnings.push(`"${file.path}" is a compressed build file. In Unity, set Compression Format to Disabled or turn on Decompression Fallback.`);
      }
      if (/\.html?$/i.test(file.path) && file.text && /\b(src|href)\s*=\s*["']\/(?!\/)/i.test(file.text)) {
        warnings.push(`"${file.path}" uses paths that start with "/". Make them relative (remove the leading slash).`);
      }
    }

    let hostedAt = null;
    try { hostedAt = normalizeHost(meta.hostedAt); } catch (error) { errors.push(error.message); }

    const published = playable ? list : list.filter((f) => f.path === cover);
    const build = (await sha256(published.map((f) => `${f.path}\n${f.sha256}\n`).join(''))).slice(0, 16);

    const game = { id, version: String(meta.version || '1.0.0'), build, status };
    for (const field of TEXT_FIELDS) {
      const value = cleanText(meta[field]);
      if (value !== undefined) game[field] = value;
    }
    if (meta.released) game.released = String(meta.released);
    if (/^#[0-9a-f]{6}$/i.test(meta.accent || '')) game.accent = meta.accent;
    if (meta.featured) game.featured = true;
    if (Number.isFinite(meta.order)) game.order = meta.order;
    game.base = hostedAt || `games/${id}/`;
    game.entry = entry;
    if (cover) game.cover = cover;
    game.size = published.reduce((sum, f) => sum + f.size, 0);
    game.files = published.map(({ path, size, sha256: hash }) => ({ path, size, sha256: hash }));

    return { game, errors, warnings };
  }

  function sortGames(games) {
    const rank = (g) => (Number.isFinite(g.order) ? g.order : 1000);
    return [...games].sort((a, b) =>
      (a.status === 'coming-soon') - (b.status === 'coming-soon') ||
      rank(a) - rank(b) ||
      Boolean(b.featured) - Boolean(a.featured) ||
      String(b.released || '').localeCompare(String(a.released || '')) ||
      a.id.localeCompare(b.id));
  }

  const catalogOf = (games) => ({ schema: 1, games: sortGames(games.filter((g) => g.status !== 'hidden')) });
  const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;

  return { ID_PATTERN, META_FILE, isIgnored, slugify, template, describeGame, sortGames, catalogOf, serialize };
});
