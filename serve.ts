// DRIFTLIGHT — local play-test server (Node 22, standard library only).
//
// Serves the static game under game/ at http://localhost:8080 so it can be
// played and screenshotted in a desktop browser:
//
//   node serve.ts
//
// The game itself needs no server and no network: any static file server
// over game/ works the same. This file is a developer convenience only and
// is not part of the hand-in.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const port = 8080;

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]!);
    const rel = normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
    if (rel.startsWith('..')) {
      res.writeHead(403).end('forbidden');
      return;
    }
    const body = await readFile(join(gameDir, rel));
    res.writeHead(200, { 'content-type': contentTypes[extname(rel)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
  }
});

server.listen(port, () => {
  console.log(`DRIFTLIGHT play-test server: http://localhost:${port}`);
});
