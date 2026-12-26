// Adapted from DeskPark apps/server/src/server.ts and net.ts (MIT, solitern).
import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { ServerMessage } from '../protocol';
import { DEFAULT_CONFIG, Hub, type ServerConfig } from './rooms';

/** 与网页共用端口。浏览器连接必须同源，非浏览器客户端可以不带 Origin。 */
export function attachToServer(server: Server, config: Partial<ServerConfig> = {}) {
  const hub = new Hub({ ...DEFAULT_CONFIG, ...config });
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
    verifyClient: ({ req, secure }: { req: IncomingMessage; secure: boolean }) => {
      const { origin, host } = req.headers;
      return origin === undefined || origin === `${secure ? 'https' : 'http'}://${host}`;
    },
  });
  // 每个 IP 的同时连接数上限，防止单个来源占满资源
  const perIp = new Map<string, number>();
  const maxPerIp = 20;
  wss.on('connection', (socket, req) => {
    socket.on('error', () => socket.close());
    const ip = req.socket.remoteAddress ?? 'unknown';
    const n = (perIp.get(ip) ?? 0) + 1;
    if (n > maxPerIp) {
      socket.close(1008, 'too many connections');
      return;
    }
    perIp.set(ip, n);
    socket.on('close', () => {
      const left = (perIp.get(ip) ?? 1) - 1;
      if (left <= 0) perIp.delete(ip);
      else perIp.set(ip, left);
    });
    const send = (msg: ServerMessage) => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(msg));
    };
    const { onMessage, onClose } = hub.connect(send);
    // 简单限流：每秒最多 30 条消息
    let windowStart = Date.now();
    let count = 0;
    socket.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > 30) {
        if (count === 31) send({ t: 'error', message: '操作太频繁，请稍后再试' });
        return;
      }
      onMessage(data.toString());
    });
    socket.on('close', onClose);
  });

  // 心跳：清理僵尸连接
  const alive = new WeakSet<object>();
  wss.on('connection', (socket) => {
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
  });
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
    }
  }, 30_000);
  const sweeper = setInterval(() => hub.sweep(), 30_000);

  const close = async () => {
    clearInterval(heartbeat);
    clearInterval(sweeper);
    hub.dispose();
    for (const s of wss.clients) s.terminate();
    await new Promise<void>((r) => wss.close(() => r()));
  };

  return { hub, close };
}
