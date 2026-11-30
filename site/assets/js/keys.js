/* Names shared by the launcher and the service worker. Loaded as a classic script by both. */
((scope) => {
  'use strict';

  const TYPES = {
    html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
    mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
    webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', xml: 'application/xml',
    csv: 'text/csv; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', mp3: 'audio/mpeg',
    ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', mp4: 'video/mp4',
    webm: 'video/webm', wasm: 'application/wasm', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
    otf: 'font/otf', glb: 'model/gltf-binary', gltf: 'model/gltf+json', fnt: 'text/plain; charset=utf-8',
    atlas: 'text/plain; charset=utf-8', glsl: 'text/plain; charset=utf-8',
  };
  const PREFIX = 'utr-game:';
  const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

  scope.UTRKeys = Object.freeze({
    PREFIX,
    encodePath,
    cacheName: (id, build) => `${PREFIX}${id}:${build}`,
    /** Address of an installed file, relative to the folder the launcher is served from. */
    playPath: (id, build, file) => `play/${encodeURIComponent(id)}/${encodeURIComponent(build)}/${encodePath(file)}`,
    mime: (path) => TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] || 'application/octet-stream',
  });
})(self);
