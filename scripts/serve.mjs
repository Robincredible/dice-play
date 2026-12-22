// A tiny web server to try the page on this computer: npm start, then open http://localhost:4321.
// Only this computer can reach it. (On the internet, GitHub Pages serves the same site folder.)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folder with the finished website. */
export const SITE = fileURLToPath(new URL('../site', import.meta.url));
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.map': 'application/json',
};

/** Serves the site folder on a port (0: any free one). Gives the address and the server. */
export async function serve(port) {
  const server = createServer(async (req, res) => {
    try {
      // (normalize() takes out any ../ so nothing outside the folder is served. An address that makes no
      // sense, such as /%, gives an error here, and is then "not found" like any other missing file.)
      const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
      const file = path.endsWith('/') ? `${path}index.html` : path;
      const body = await readFile(join(SITE, file));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  await new Promise((done, fail) => server.once('error', fail).listen(port, '127.0.0.1', done));
  return { url: `http://localhost:${server.address().port}/`, server };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve(Number(process.env.PORT) || 4321);
  console.log(`The dice are at ${url} (Ctrl + C stops this)`);
}
