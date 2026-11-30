#!/usr/bin/env node
/* A small local web server for trying the launcher on your computer.
 *   node tools/serve.mjs            then open http://localhost:8080
 *   node tools/serve.mjs 3000       use another port
 */
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
globalThis.self = globalThis;
require('../site/assets/js/keys.js');
const { mime } = globalThis.UTRKeys;

const here = dirname(fileURLToPath(import.meta.url));

/**
 * @param {object} [options]
 * @param {string} [options.dir]    folder to serve
 * @param {string} [options.base]   path the site appears under, e.g. "/utr/"
 * @param {(path:string, req:object, res:object)=>boolean|Promise<boolean>} [options.intercept]
 */
export function serve({ dir = join(here, '..', 'site'), port = 8080, base = '/', host = '127.0.0.1', intercept } = {}) {
  const rootDir = resolve(dir);
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      let path = decodeURIComponent(url.pathname);
      if (path === base.slice(0, -1)) { res.writeHead(301, { Location: base }); res.end(); return; }
      if (!path.startsWith(base)) { res.writeHead(404); res.end('Not found'); return; }
      path = path.slice(base.length);
      if (intercept && (await intercept(path, req, res))) return;

      let file = resolve(rootDir, path);
      if (file !== rootDir && !file.startsWith(rootDir + sep)) { res.writeHead(403); res.end(); return; }
      let info = await stat(file).catch(() => null);
      if (info?.isDirectory()) { file = join(file, 'index.html'); info = await stat(file).catch(() => null); }
      let status = 200;
      if (!info) { file = join(rootDir, '404.html'); info = await stat(file).catch(() => null); status = 404; }
      if (!info) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(status, {
        'Content-Type': mime(file),
        'Content-Length': info.size,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => ok(server));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8080;
  serve({ port }).then(() => console.log(`UTR Games is running at http://localhost:${port}\nPress Ctrl+C to stop.`))
    .catch((error) => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: node tools/serve.mjs ${port + 1}` : error.message); process.exitCode = 1; });
}
