import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { attachToServer } from './server';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/game.js', ['game.js', 'text/javascript']],
  ['/game.css', ['game.css', 'text/css']],
  ['/DeskPark.LICENSE', ['DeskPark.LICENSE', 'text/plain']],
  ['/LICENSE', ['LICENSE', 'text/plain']],
]);
const server = createServer(async (req, res) => {
  const asset = assets.get(req.url?.split('?')[0] ?? '');
  if (!asset || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL('../dist/' + asset[0], import.meta.url));
    res.writeHead(200, {
      'Content-Type': asset[1] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    });
    res.end(data);
  } catch {
    res.writeHead(503).end('Run npm run build first.');
  }
});

const service = attachToServer(server);
server.listen(port, host, () => console.log('捣红三  http://' + host + ':' + port + '/'));
function stop() {
  service.close();
  server.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
