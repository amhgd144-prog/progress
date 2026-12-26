// Local static preview. Expose only regular app assets in setlog/.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, sep } from 'node:path';
const root = await realpath(new URL('../setlog/', import.meta.url));
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};
createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = await realpath(root + (path === '/' ? '/index.html' : path));
    const mime = types[extname(file)];
    if (!file.startsWith(root + sep) || !mime) throw Error();
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
}).listen(8080, 'localhost', () => console.log('Open http://localhost:8080'));
