// Adapted from DeskPark apps/server/src/rooms.ts (MIT, solitern).
import { randomBytes } from 'node:crypto';
import { Table, type TableSeat } from '../engine/core/table';
import { hong3 } from '../engine/hong3';
import type { ClientMessage, RoomSnapshot, SeatInfo, ServerMessage } from '../protocol';
import {
  EMOTES,
  cleanPlayerName,
  PLAY_LOG_SYNC,
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  normalizeRoomCode,
} from '../protocol';

/** 一个连接到服务器的玩家（以 token 识别，断线重连后身份不变）。 */
export interface Client {
  id: string;
  token: string;
  name: string;
  send: ((msg: ServerMessage) => void) | null;
  roomCode: string | null;
  lastSeen: number;
  lastEmote?: number;
  /** 最近加入失败（房间号不存在）的时间，防止穷举房间号 */
  joinFails?: number[];
}

interface SeatState extends SeatInfo {
  /** 断线时间，用于等待阶段清理座位 */
  disconnectedAt?: number;
}

export interface ServerConfig {
  turnTimeoutMs: number;
  /** 等待中的房间里，断线多久后释放座位 */
  seatGraceMs: number;
  /** 房间里没有在线真人多久后删除 */
  roomIdleMs: number;
  log?: (...args: unknown[]) => void;
}

export const DEFAULT_CONFIG: ServerConfig = {
  turnTimeoutMs: 30_000,
  seatGraceMs: 120_000,
  roomIdleMs: 15 * 60_000,
};

function humanSeat(c: Client): SeatState {
  return { kind: 'human', playerId: c.id, name: c.name, connected: true };
}

function botSeat(index: number): SeatState {
  return { kind: 'bot', name: `电脑${index + 1}` };
}

function randomId(): string {
  return randomBytes(9).toString('base64url');
}

function cleanName(name: unknown): string {
  return cleanPlayerName(name) || '玩家';
}

const EMOTE_SET = new Set<string>(EMOTES);
const JOIN_FAIL_WINDOW_MS = 60_000;
const JOIN_FAIL_LIMIT = 8;

class Room {
  seats: SeatState[];
  spectators = new Set<string>();
  table: Table<typeof hong3> | null = null;
  status: RoomSnapshot['status'] = 'waiting';
  matchNo = 0;
  lastActive = Date.now();
  private samePlayers = true;
  private unsubscribe: (() => void) | null = null;

  constructor(
    readonly hub: Hub,
    readonly code: string,
    seatCount: number,
    public hostId: string,
  ) {
    this.seats = Array.from({ length: seatCount }, () => ({ kind: 'empty' }) as SeatState);
  }

  seatOf(clientId: string): number | null {
    const i = this.seats.findIndex((s) => s.kind === 'human' && s.playerId === clientId);
    return i >= 0 ? i : null;
  }

  memberIds(): string[] {
    const ids = this.seats.filter((s) => s.kind === 'human').map((s) => s.playerId!);
    return [...new Set([...ids, ...this.spectators])];
  }

  snapshot(): RoomSnapshot {
    return {
      code: this.code,
      gameId: hong3.meta.id,
      hostId: this.hostId,
      status: this.status,
      seats: this.seats.map(({ kind, name, playerId, connected, auto }) => ({
        kind,
        name,
        playerId,
        connected,
        auto,
      })),
      spectators: this.spectators.size,
      matchNo: this.matchNo,
    };
  }

  broadcastRoom(): void {
    const room = this.snapshot();
    for (const id of this.memberIds()) {
      const c = this.hub.clientById(id);
      c?.send?.({ t: 'room', room, you: { seat: this.seatOf(id), isHost: id === this.hostId } });
    }
  }

  /** withLog：加入 / 重连时补发最近的出牌记录；广播每一步时只带 last.log 增量 */
  sendGame(clientId: string, withLog = false): void {
    const t = this.table;
    const c = this.hub.clientById(clientId);
    if (!t || !c?.send) return;
    const seat = this.seatOf(clientId);
    c.send({
      t: 'game',
      matchNo: this.matchNo,
      version: t.version,
      seat,
      view: t.view(seat),
      deadlines: { ...t.deadlines },
      serverTime: Date.now(),
      over: t.isOver(),
      last: t.lastAction
        ? {
            seat: t.lastAction.seat,
            type: String((t.lastAction.action as { type?: unknown })?.type ?? ''),
            log: t.lastAction.log.length ? t.lastAction.log : undefined,
          }
        : null,
      log: withLog
        ? t.log.slice(-PLAY_LOG_SYNC).map(({ seat: s, text }) => ({ seat: s, text }))
        : undefined,
    });
  }

  broadcastGame(): void {
    for (const id of this.memberIds()) this.sendGame(id);
  }

  transferHost(): void {
    const members = this.memberIds();
    if (members.includes(this.hostId)) return;
    this.hostId = members.find((id) => this.hub.clientById(id)?.send) ?? members[0] ?? '';
  }

  hasOnlineHumans(): boolean {
    return this.memberIds().some((id) => !!this.hub.clientById(id)?.send);
  }

  start(): string | null {
    const humans = this.seats.filter((s) => s.kind === 'human').length;
    if (humans === 0) return '至少需要一名玩家';
    this.seats.forEach((st, idx) => {
      if (st.kind === 'empty') this.seats[idx] = botSeat(idx);
      // 托管只用于当前局。重新发牌后由真人自己决定是否继续托管。
      if (st.kind === 'human') st.auto = false;
    });
    const dealer = this.samePlayers && this.table?.isOver() ? this.table.state.finish[0] : undefined;
    this.samePlayers = true;
    this.dispose();
    const tableSeats: TableSeat[] = this.seats.map((s) => ({
      name: s.name ?? '玩家',
      isBot: s.kind === 'bot',
      auto: !!s.auto,
      connected: s.kind === 'bot' ? true : !!(s.playerId && this.hub.clientById(s.playerId)?.send),
    }));
    this.table = new Table(
      hong3,
      tableSeats,
      { dealer },
      {
        humanTimeoutMs: this.hub.config.turnTimeoutMs,
        onError: (e) => this.hub.config.log?.('[table]', this.code, e),
      },
    );
    this.matchNo++;
    this.status = 'playing';
    this.unsubscribe = this.table.subscribe(() => {
      this.lastActive = Date.now();
      if (this.table?.isOver() && this.status === 'playing') {
        this.status = 'finished';
        this.broadcastRoom();
      }
      this.broadcastGame();
    });
    this.table.start();
    this.broadcastRoom();
    this.broadcastGame();
    return null;
  }

  /** 换人后不继承发牌位，也不把上一局手牌发给新入座者。 */
  changePlayers(): void {
    this.samePlayers = false;
    if (this.status === 'finished') {
      this.dispose();
      this.status = 'waiting';
    }
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.table?.dispose();
    this.table = null;
  }
}

/** 管理所有客户端与房间。与传输层解耦，便于测试。 */
export class Hub {
  private clientsByToken = new Map<string, Client>();
  private clientsById = new Map<string, Client>();
  rooms = new Map<string, Room>();

  constructor(readonly config: ServerConfig = DEFAULT_CONFIG) {}

  clientById(id: string): Client | undefined {
    return this.clientsById.get(id);
  }

  stats() {
    return {
      rooms: this.rooms.size,
      clients: [...this.clientsById.values()].filter((c) => c.send).length,
    };
  }

  /** 新连接：返回该连接的消息处理器与断开回调。 */
  connect(send: (msg: ServerMessage) => void) {
    let client: Client | null = null;
    const onMessage = (raw: unknown) => {
      let msg: ClientMessage;
      try {
        msg = (typeof raw === 'string' ? JSON.parse(raw) : raw) as ClientMessage;
      } catch {
        return send({ t: 'error', message: '消息格式错误' });
      }
      if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') return;
      if (msg.t === 'ping') return send({ t: 'pong', serverTime: Date.now() });
      if (msg.t === 'hello') {
        if (client) return send({ t: 'error', message: '已完成连接' });
        if (msg.v !== PROTOCOL_VERSION) {
          return send({ t: 'error', message: '客户端版本不匹配，请刷新页面', code: 'version' });
        }
        if (typeof msg.token !== 'string' || !/^[a-zA-Z0-9_-]{16,64}$/.test(msg.token)) {
          return send({ t: 'error', message: '无效会话，请刷新页面', code: 'token' });
        }
        client = this.hello(msg, send);
        return;
      }
      if (!client) return send({ t: 'error', message: '请先连接', code: 'no-hello' });
      // 换页登录后旧连接即使尚未关闭，也不能再操作原座位。
      if (client.send !== send) return;
      client.lastSeen = Date.now();
      try {
        this.handle(client, msg);
      } catch (e) {
        this.config.log?.('[hub] error handling', msg.t, e);
        send({ t: 'error', message: '服务器内部错误' });
      }
    };
    const onClose = () => {
      if (client) this.detach(client, send);
    };
    return { onMessage, onClose };
  }

  /** 仅当前连接断开后才转入离线托管。 */
  private detach(client: Client, send: (msg: ServerMessage) => void): void {
    if (client.send !== send) return;
    client.send = null;
    client.lastSeen = Date.now();
    const room = client.roomCode ? this.rooms.get(client.roomCode) : undefined;
    if (!room) return;
    const seat = room.seatOf(client.id);
    if (seat !== null) {
      room.seats[seat].connected = false;
      room.seats[seat].disconnectedAt = Date.now();
      room.table?.setConnected(seat, false);
    } else {
      room.spectators.delete(client.id);
      client.roomCode = null;
      room.transferHost();
    }
    room.broadcastRoom();
  }

  private hello(
    msg: Extract<ClientMessage, { t: 'hello' }>,
    send: (m: ServerMessage) => void,
  ): Client {
    const token = msg.token;
    let client = this.clientsByToken.get(token);
    if (!client) {
      client = {
        id: randomId(),
        token,
        name: cleanName(msg.name),
        send: null,
        roomCode: null,
        lastSeen: Date.now(),
      };
      this.clientsByToken.set(token, client);
      this.clientsById.set(client.id, client);
    } else {
      client.name = cleanName(msg.name);
    }
    // 同一身份在新页面登录：旧连接让位
    if (client.send && client.send !== send)
      client.send({ t: 'error', message: '已在其他页面登录', code: 'replaced' });
    client.send = send;
    client.lastSeen = Date.now();
    send({ t: 'welcome', playerId: client.id, name: client.name });

    const room = client.roomCode ? this.rooms.get(client.roomCode) : undefined;
    if (room) {
      const seat = room.seatOf(client.id);
      if (seat !== null) {
        room.seats[seat].connected = true;
        room.seats[seat].name = client.name;
        delete room.seats[seat].disconnectedAt;
        if (room.table) room.table.seats[seat].name = client.name;
        room.table?.setConnected(seat, true);
      }
      room.broadcastRoom();
      room.sendGame(client.id, true);
    } else {
      client.roomCode = null;
    }
    return client;
  }

  private error(c: Client, message: string, code?: string): void {
    c.send?.({ t: 'error', message, ...(code ? { code } : {}) });
  }

  private handle(c: Client, msg: ClientMessage): void {
    const room = c.roomCode ? this.rooms.get(c.roomCode) : undefined;
    switch (msg.t) {
      case 'create': {
        if (msg.gameId !== hong3.meta.id) return this.error(c, '未知玩法');
        if (![3, 4, 5].includes(msg.seats)) return this.error(c, '请选择 3、4 或 5 人');
        if (room) this.leave(c, room);
        const code = this.newCode();
        const r = new Room(this, code, msg.seats, c.id);
        r.seats[0] = humanSeat(c);
        this.rooms.set(code, r);
        c.roomCode = code;
        r.broadcastRoom();
        return;
      }
      case 'join': {
        const code = typeof msg.code === 'string' ? normalizeRoomCode(msg.code) : '';
        const now = Date.now();
        const fails = (c.joinFails ?? []).filter((t) => now - t < JOIN_FAIL_WINDOW_MS);
        if (fails.length >= JOIN_FAIL_LIMIT) {
          c.joinFails = fails;
          return this.error(c, '尝试太频繁了，请稍后再试');
        }
        const r = this.rooms.get(code);
        if (!r) {
          c.joinFails = [...fails, now];
          return this.error(c, `房间 ${code || ''} 不存在或已解散`, 'no-room');
        }
        if (room && room !== r) this.leave(c, room);
        c.roomCode = code;
        const isNew = r.seatOf(c.id) === null && !r.spectators.has(c.id);
        if (isNew) {
          const empty = r.status === 'waiting' ? r.seats.findIndex((s) => s.kind === 'empty') : -1;
          if (empty >= 0) r.seats[empty] = humanSeat(c);
          else r.spectators.add(c.id);
        }
        r.transferHost();
        r.lastActive = Date.now();
        r.broadcastRoom();
        r.sendGame(c.id, true);
        return;
      }
      case 'leave': {
        if (room) this.leave(c, room);
        c.send?.({ t: 'left' });
        return;
      }
    }

    if (!room) return this.error(c, '你不在房间中');
    const isHost = room.hostId === c.id;
    const seat = room.seatOf(c.id);
    const waiting = room.status !== 'playing';

    switch (msg.t) {
      case 'sit': {
        if (!waiting) return this.error(c, '对局进行中不能换座');
        const target = Number.isInteger(msg.seat) && room.seats[msg.seat];
        if (!target || target.kind !== 'empty') return this.error(c, '这个座位不可用');
        room.changePlayers();
        if (seat !== null) room.seats[seat] = { kind: 'empty' };
        room.spectators.delete(c.id);
        room.seats[msg.seat] = humanSeat(c);
        room.broadcastRoom();
        return;
      }
      case 'bot': {
        if (!isHost) return this.error(c, '只有房主可以操作');
        if (!waiting) return this.error(c, '对局进行中');
        const s = Number.isInteger(msg.seat) && room.seats[msg.seat];
        if (!s || typeof msg.add !== 'boolean' || s.kind !== (msg.add ? 'empty' : 'bot')) {
          return this.error(c, '此座位不能更改');
        }
        room.changePlayers();
        room.seats[msg.seat] = msg.add ? botSeat(msg.seat) : { kind: 'empty' };
        room.broadcastRoom();
        return;
      }
      case 'start': {
        if (!isHost) return this.error(c, '只有房主可以开始');
        if (room.status === 'playing') return this.error(c, '对局已经开始');
        // 原来的真人都离开了，观战房主可以在下一局替补入座。
        if (seat === null && room.seats.every((s) => s.kind !== 'human')) {
          room.changePlayers();
          room.spectators.delete(c.id);
          room.seats[0] = humanSeat(c);
        }
        const err = room.start();
        if (err) this.error(c, err);
        return;
      }
      case 'act': {
        if (seat === null || !room.table) return this.error(c, '你没有参与这局');
        if (msg.matchNo !== room.matchNo || msg.version !== room.table.version) {
          this.error(c, '牌局已更新，请重新选择', 'stale');
          room.sendGame(c.id, true);
          return;
        }
        const err = room.table.act(seat, msg.action);
        if (err) {
          this.error(c, err);
          room.sendGame(c.id, true);
        }
        return;
      }
      case 'auto': {
        if (seat === null || typeof msg.on !== 'boolean') return;
        room.seats[seat].auto = msg.on;
        room.table?.setAuto(seat, msg.on);
        room.broadcastRoom();
        return;
      }
      case 'emote': {
        if (seat === null || waiting || !room.table?.state.finish.includes(seat)) {
          return this.error(c, '脱局后才可发送表情');
        }
        const emote = msg.emote;
        if (!EMOTE_SET.has(emote)) return;
        const now = Date.now();
        if (c.lastEmote && now - c.lastEmote < 1000) return;
        c.lastEmote = now;
        for (const id of room.memberIds()) {
          this.clientById(id)?.send?.({ t: 'emote', seat, emote, name: c.name });
        }
        return;
      }
    }
  }

  private leave(c: Client, room: Room): void {
    const seat = room.seatOf(c.id);
    room.spectators.delete(c.id);
    if (seat !== null) {
      room.changePlayers();
      if (room.status === 'playing') {
        // 对局中离开：座位交给电脑
        room.seats[seat] = { kind: 'bot', name: `${c.name}(电脑)` };
        room.table?.setSeat(seat, { isBot: true, name: `${c.name}(电脑)` });
      } else {
        room.seats[seat] = { kind: 'empty' };
      }
    }
    c.roomCode = null;
    if (room.memberIds().length === 0) {
      this.removeRoom(room);
    } else {
      room.transferHost();
      room.broadcastRoom();
    }
  }

  private removeRoom(room: Room): void {
    room.dispose();
    this.rooms.delete(room.code);
    for (const id of room.memberIds()) {
      const c = this.clientById(id);
      if (c && c.roomCode === room.code) c.roomCode = null;
    }
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      const bytes = randomBytes(ROOM_CODE_LENGTH);
      for (let i = 0; i < ROOM_CODE_LENGTH; i++)
        code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
      if (!this.rooms.has(code)) return code;
    }
  }

  /** 定期清理：释放长时间断线的等待座位、删除空闲房间、遗忘久未出现的身份。 */
  sweep(now = Date.now()): void {
    for (const room of [...this.rooms.values()]) {
      if (room.status !== 'playing') {
        let changed = false;
        room.seats.forEach((s, i) => {
          if (
            s.kind === 'human' &&
            s.connected === false &&
            s.disconnectedAt &&
            now - s.disconnectedAt > this.config.seatGraceMs
          ) {
            const c = this.clientById(s.playerId!);
            if (c && c.roomCode === room.code) c.roomCode = null;
            room.changePlayers();
            room.seats[i] = { kind: 'empty' };
            changed = true;
          }
        });
        if (changed) {
          room.transferHost();
          room.broadcastRoom();
        }
      }
      if (room.hasOnlineHumans()) room.lastActive = now;
      else if (now - room.lastActive > this.config.roomIdleMs) this.removeRoom(room);
    }
    for (const c of [...this.clientsById.values()]) {
      if (!c.send && !c.roomCode && now - c.lastSeen > 24 * 3600_000) {
        this.clientsById.delete(c.id);
        this.clientsByToken.delete(c.token);
      }
    }
  }

  dispose(): void {
    for (const r of this.rooms.values()) r.dispose();
    this.rooms.clear();
    this.clientsByToken.clear();
    this.clientsById.clear();
  }
}
