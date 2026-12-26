import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { legalPlays } from '../engine/hong3';
import { type ClientMessage, PROTOCOL_VERSION, type ServerMessage } from '../protocol';
import { Hub } from '../server/rooms';
import { attachToServer } from '../server/server';

type ByType<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

/** 通过真实 /ws 连接，只用玩家收到的视图驱动操作。 */
async function serve(t: TestContext, turnTimeoutMs = 30_000) {
  const http = createServer();
  const { close } = attachToServer(http, { turnTimeoutMs });
  t.after(async () => {
    await close();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const addr = http.address();
  assert(addr && typeof addr !== 'string');
  const url = `ws://127.0.0.1:${addr.port}/ws`;
  const origin = `http://127.0.0.1:${addr.port}`;

  async function connect(index: number, token: string = randomUUID()) {
    const ws = new WebSocket(url, { origin });
    const inbox: ServerMessage[] = [];
    const events = new EventEmitter();
    ws.on('message', data => {
      inbox.push(JSON.parse(data.toString()));
      events.emit('message');
    });
    await once(ws, 'open');

    async function receive<T extends ServerMessage['t']>(
      type: T,
      filter: (m: ByType<T>) => boolean = () => true,
    ): Promise<ByType<T>> {
      const signal = AbortSignal.timeout(5000);
      for (;;) {
        const i = inbox.findIndex(m => m.t === type && filter(m as ByType<T>));
        if (i >= 0) return inbox.splice(i, 1)[0] as ByType<T>;
        if (type !== 'error') {
          const error = inbox.find(m => m.t === 'error');
          if (error) assert.fail(error.message);
        }
        await once(events, 'message', { signal });
      }
    }

    // 保留真实服务的每秒限流，多局高速回放也要遵守。
    let sent = 0;
    async function send(m: ClientMessage) {
      if (++sent % 26 === 0) await delay(1050);
      ws.send(JSON.stringify(m));
    }
    await send({ t: 'hello', v: PROTOCOL_VERSION, token, name: `玩家${index}` });
    const { playerId } = await receive('welcome');
    return { ws, token, playerId, send, receive };
  }
  return { connect, url };
}

async function openRoom(t: TestContext, n: number, turnTimeoutMs?: number) {
  const { connect } = await serve(t, turnTimeoutMs);
  const host = await connect(0);
  await host.send({ t: 'create', gameId: 'hong3', seats: n });
  const { room, you } = await host.receive('room');
  assert.equal(you.isHost, true);
  assert.equal(room.seats.length, n);
  const clients = [host];
  for (let i = 1; i < n; i++) {
    const peer = await connect(i);
    await peer.send({ t: 'join', code: room.code.toLowerCase() });
    assert.equal((await peer.receive('room')).you.seat, i);
    clients.push(peer);
  }
  return { clients, connect, code: room.code };
}

for (const n of [3, 4, 5]) {
  test(`${n} 个独立连接从建房到结算和续局，逐步核对各自手牌与共同桌面`, async t => {
    const { clients, connect, code } = await openRoom(t, n);
    const host = clients[0];
    await clients[1].send({ t: 'start' });
    assert.match((await clients[1].receive('error')).message, /房主/);
    await host.send({ t: 'start' });

    const spectator = await connect(n);
    await spectator.send({ t: 'join', code });
    assert.equal((await spectator.receive('room')).you.seat, null);
    const watch = await spectator.receive('game');
    assert.deepEqual(watch.view.hand, []);
    assert.equal(watch.view.heart, null);
    assert.equal(watch.view.redSeats, null);
    assert(!('hands' in watch.view) && !('heartOwner' in watch.view));
    await spectator.send({ t: 'act', matchNo: 1, version: 0, action: { type: 'pass' } });
    assert.match((await spectator.receive('error')).message, /没有参与/);
    await spectator.send({ t: 'leave' });
    await spectator.receive('left');
    await host.send({ t: 'emote', emote: '👍' });
    assert.match((await host.receive('error')).message, /脱局/);

    let sentEmote = false;
    for (let version = 0; ; version++) {
      assert(version < 300, '牌局应在有限步内结束');
      const games = await Promise.all(clients.map(c => c.receive('game', m => m.version === version)));
      const first = games[0];
      const { turn, finish, counts } = first.view;
      const ids = games.flatMap(m => m.view.hand.map(c => c.id));
      assert.equal(new Set(ids).size, ids.length);
      if (version === 0) assert.equal(ids.length, 54);
      games.forEach((m, i) => {
        assert.equal(m.seat, i);
        assert.equal(m.view.hand.length, counts[i]);
        assert.equal(m.view.turn, turn);
        assert.deepEqual(m.view.counts, counts);
        assert.deepEqual(m.view.last, first.view.last);
        assert.deepEqual(m.view.finish, finish);
        assert.equal(m.view.winner, first.view.winner);
        assert.deepEqual(m.view.scores, first.view.scores);
        assert.equal(m.over, first.over);
        assert(!('hands' in m.view) && !('heartOwner' in m.view));
        if (!m.over) assert.equal(m.view.redSeats, null);
      });
      if (first.over) {
        assert(first.view.winner && finish.length && first.view.scores);
        if (n === 3) assert(sentEmote);
        await host.receive('room', m => m.room.status === 'finished');
        await host.send({ t: 'auto', on: true });
        await host.receive('room', m => m.room.seats[0].auto === true);
        await host.send({ t: 'start' });
        const nextRoom = await host.receive('room', m => m.room.matchNo === 2);
        assert.equal(nextRoom.room.seats[0].auto, false);
        const next = await host.receive('game', m => m.matchNo === 2);
        assert.equal(next.view.dealer, (finish[0] + 1) % n);
        assert.equal(next.version, 0);
        assert.equal(next.view.heart, null);
        await host.send({ t: 'act', matchNo: 1, version: 0, action: { type: 'pass' } });
        assert.equal((await host.receive('error')).code, 'stale');
        break;
      }
      if (finish.length && !sentEmote) {
        await clients[finish[0]].send({ t: 'emote', emote: '👍' });
        const emote = await clients[turn].receive('emote');
        assert.equal(emote.seat, finish[0]);
        assert.equal(emote.emote, '👍');
        sentEmote = true;
      }
      const view = games[turn].view;
      // 三人局让 ♥3 持有者在首人脱局前只领出单张，不接牌，
      // 确保出现“已脱局但本局尚未结束”的表情发送窗口。
      const hold = n === 3 && !finish.length && view.hand.some(c => c.rank === 3 && c.suit === 'H');
      const play = hold
        ? (view.last ? undefined : legalPlays(view).find(ids => ids.length === 1))
        : legalPlays(view)[0];
      const action = play ? { type: 'play', ids: play } : { type: 'pass' };
      await clients[turn].send({ t: 'act', matchNo: 1, version, action });
    }
  });
}

test('掉线后代打，恢复同一座位与日志，过期操作和旧连接不能代替新连接行牌', async t => {
  const { clients, connect } = await openRoom(t, 3);
  await clients[0].send({ t: 'start' });
  const initial = await Promise.all(clients.map(c => c.receive('game')));
  const seat = initial[0].view.turn;
  const other = clients[(seat + 1) % 3];
  const old = clients[seat];
  const pass: ClientMessage = { t: 'act', matchNo: 1, version: 0, action: { type: 'pass' } };
  await other.send(pass);
  assert.match((await other.receive('error')).message, /轮到/);
  await old.send(pass);
  assert.match((await old.receive('error')).message, /首出/);
  const foreignId = initial[(seat + 1) % 3].view.hand[0].id;
  await old.send({ ...pass, action: { type: 'play', ids: [foreignId] } });
  assert.match((await old.receive('error')).message, /手牌/);
  old.ws.close();
  await other.receive('room', m => m.room.seats[seat].connected === false);
  const played = await other.receive('game', m => m.version === 1);
  assert.equal(played.last?.seat, seat);
  assert(played.view.last?.cards.some(c => c.rank === 5 && c.suit === 'H'));

  const resumed = await connect(seat, old.token);
  assert.equal(resumed.playerId, old.playerId);
  assert.equal((await resumed.receive('room')).you.seat, seat);
  const restored = await resumed.receive('game', m => !!m.log?.length);
  assert.equal(restored.version, 1);
  assert.deepEqual(restored.view.hand, initial[seat].view.hand.filter(c =>
    !played.view.last?.cards.some(p => p.id === c.id),
  ));
  await resumed.send(pass);
  assert.equal((await resumed.receive('error')).code, 'stale');
  const current = await connect(seat, old.token);
  assert.equal((await resumed.receive('error')).code, 'replaced');
  await resumed.send({ t: 'leave' });
  await resumed.send({ t: 'ping' });
  await resumed.receive('pong');
  await current.send({ t: 'auto', on: true });
  await current.receive('room', m => m.room.seats[seat].auto === true);
});

test('房主补电脑、换座、离开交接与真人超时自动出牌', async t => {
  const { connect } = await serve(t, 100);
  const host = await connect(0);
  await host.send({ t: 'create', gameId: 'hong3', seats: 2 });
  await host.receive('error');
  await host.send({ t: 'create', gameId: 'hong3', seats: 4 });
  const { room } = await host.receive('room');
  await host.send({ t: 'bot', seat: 1, add: true });
  await host.receive('room', m => m.room.seats[1].kind === 'bot');
  const peer = await connect(1);
  await peer.send({ t: 'join', code: room.code });
  assert.equal((await peer.receive('room')).you.seat, 2);
  await peer.send({ t: 'sit', seat: 3 });
  await peer.receive('room', m => m.you.seat === 3);
  await host.send({ t: 'leave' });
  await peer.receive('room', m => m.you.isHost);
  await peer.send({ t: 'start' });
  const start = await peer.receive('room', m => m.room.status === 'playing');
  assert.equal(start.room.seats.filter(s => s.kind === 'bot').length, 3);
  await peer.receive('game', m => m.last?.seat === 3);
});

test('浏览器跨域连接被拒绝', async t => {
  const { url } = await serve(t);
  const ws = new WebSocket(url, { origin: 'https://example.invalid' });
  const [error] = await once(ws, 'error');
  assert.match(error.message, /401/);
});

test('等待房断线宽限期内保留座位，到期释放并移交房主，无在线成员后回收', t => {
  const hub = new Hub();
  t.after(() => hub.dispose());
  const inbox: ServerMessage[] = [];
  const peers = [0, 1].map(i => {
    const peer = hub.connect(m => inbox.push(m));
    peer.onMessage({ t: 'hello', v: PROTOCOL_VERSION, token: randomUUID(), name: `玩家${i}` });
    return peer;
  });
  peers[0].onMessage({ t: 'create', gameId: 'hong3', seats: 3 });
  const message = inbox.find(m => m.t === 'room');
  assert(message?.t === 'room');
  peers[1].onMessage({ t: 'join', code: message.room.code });
  peers[0].onClose();
  const now = Date.now();
  const room = hub.rooms.get(message.room.code)!;
  hub.sweep(now + 60_000);
  assert.equal(room.seats[0].kind, 'human');
  assert.equal(room.seats[0].connected, false);
  hub.sweep(now + 121_000);
  assert.equal(room.seats[0].kind, 'empty');
  assert.equal(room.hostId, room.seats[1].playerId);
  peers[1].onClose();
  hub.sweep(now + 121_000 + 16 * 60_000);
  assert.equal(hub.stats().rooms, 0);
});
