import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ico': 'image/x-icon',
};

export function serveBrowserPreview(port = 4176, { outputDirectory = 'dist-web', connectOrigins = [] } = {}) {
  const directory = resolve(app, outputDirectory);
  const connects = connectOrigins.map(value => new URL(value).origin).join(' ');
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const target = resolve(directory, '.' + (path === '/' ? '/index.html' : path));
      if (!target.startsWith(directory + sep)) {
        response.writeHead(404).end();
        return;
      }
      const content = await readFile(target);
      response.writeHead(200, {
        'Content-Type': contentTypes[extname(target)] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
        'Content-Security-Policy': "connect-src 'self' " + connects + "; img-src 'self' data: blob:; form-action 'none'; object-src 'none'",
      }).end(request.method === 'HEAD' ? undefined : content);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(port, '127.0.0.1');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  serveBrowserPreview(Number(process.env.PORT ?? 4176)).on('listening', function () {
    console.log('Sample dashboard: http://127.0.0.1:' + this.address().port);
  });
}
