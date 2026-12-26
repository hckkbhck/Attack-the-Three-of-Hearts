// Based on DeskPark apps/web/src/lib/online.ts (MIT, solitern).
import { useSyncExternalStore } from 'react';
import { PROTOCOL_VERSION, type ClientMessage, type PlayLogLine, type RoomSnapshot, type ServerMessage } from '../protocol';

type GameMessage = Extract<ServerMessage, { t: 'game' }>;
interface OnlineState {
  status: 'idle' | 'connecting' | 'reconnecting' | 'open';
  room: RoomSnapshot | null;
  you: { seat: number | null; isHost: boolean } | null;
  game: GameMessage | null;
  log: PlayLogLine[];
  clockOffset: number;
  error: string;
  reaction: string;
}

const initial: OnlineState = {
  status: 'idle', room: null, you: null, game: null, log: [], clockOffset: 0, error: '', reaction: '',
};
const sessionKey = 'hong3.room.v1';
type Session = { name: string; token: string; code: string };
function session(): Session | null {
  try { return JSON.parse(sessionStorage.getItem(sessionKey) || 'null'); }
  catch { return null; }
}

class OnlineClient {
  private state = initial;
  private listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private identity: Session | null = null;
  private retry = 0;
  private retryTimer?: number;
  private reactionTimer?: number;
  private pending?: Extract<ClientMessage, { t: 'create' | 'join' }>;

  getState = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private patch(p: Partial<OnlineState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach(fn => fn());
  }

  restore() {
    const saved = session();
    if (!saved?.code || this.identity) return;
    this.identity = saved;
    this.connect();
  }

  enter(name: string, request: NonNullable<OnlineClient['pending']>) {
    this.leave();
    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)),
      x => x.toString(16).padStart(2, '0')).join('');
    this.identity = { token, name, code: '' };
    this.pending = request;
    this.connect();
  }

  private connect() {
    if (!this.identity || this.ws) return;
    this.patch({ status: this.retry ? 'reconnecting' : 'connecting', error: '' });
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws || !this.identity) return;
      const { name, token } = this.identity;
      this.send({ t: 'hello', token, name, v: PROTOCOL_VERSION });
    };
    ws.onmessage = e => {
      if (this.ws !== ws) return;
      this.onMessage(JSON.parse(String(e.data)));
    };
    ws.onerror = () => ws.close();
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.identity) return;
      this.retry++;
      this.patch({ status: 'reconnecting' });
      const delay = Math.min(8000, 400 * 2 ** Math.min(this.retry, 5));
      this.retryTimer = window.setTimeout(() => this.connect(), delay);
    };
  }

  send(msg: ClientMessage) {
    // 出牌只允许在当前连接发送，避免断网恢复时补交过期动作。
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }
  leave(error = '') {
    clearTimeout(this.retryTimer);
    clearTimeout(this.reactionTimer);
    this.send({ t: 'leave' });
    const ws = this.ws;
    this.ws = null;
    this.identity = null;
    this.pending = undefined;
    this.retry = 0;
    ws?.close();
    try { sessionStorage.removeItem(sessionKey); } catch { /* 临时会话 */ }
    this.patch({ ...initial, error });
  }
  clearError() { this.patch({ error: '' }); }

  private nextLog(m: GameMessage): PlayLogLine[] {
    const prev = this.state.game;
    const sameMatch = !!prev && prev.matchNo === m.matchNo;
    if (m.log) return m.log.slice(-300);
    const base = sameMatch ? this.state.log : [];
    if (!m.last?.log?.length || (sameMatch && m.version <= prev.version)) return base;
    return [...base, ...m.last.log].slice(-300);
  }

  private onMessage(m: ServerMessage) {
    if (!this.identity) return;
    switch (m.t) {
      case 'welcome':
        this.retry = 0;
        if (this.identity.code) this.send({ t: 'join', code: this.identity.code });
        else if (this.pending) this.send(this.pending);
        break;
      case 'room': {
        this.identity.code = m.room.code;
        this.pending = undefined;
        try { sessionStorage.setItem(sessionKey, JSON.stringify(this.identity)); } catch { /* 可继续游戏 */ }
        const same = this.state.game?.matchNo === m.room.matchNo && m.room.status !== 'waiting';
        this.patch({ status: 'open', room: m.room, you: m.you, game: same ? this.state.game : null,
          log: same ? this.state.log : [], error: '' });
        break;
      }
      case 'game':
        if (this.state.game?.matchNo === m.matchNo && this.state.game.version > m.version) break;
        this.patch({ game: m, clockOffset: m.serverTime - Date.now(), log: this.nextLog(m) });
        break;
      case 'error':
        if (!this.state.room || ['version', 'replaced', 'no-room'].includes(m.code ?? '')) {
          if (m.code === 'replaced') {
            this.ws?.close();
            this.ws = null;
          }
          this.leave(m.message);
        } else this.patch({ error: m.message });
        break;
      case 'emote':
        this.patch({ reaction: m.name + '  ' + m.emote });
        clearTimeout(this.reactionTimer);
        this.reactionTimer = window.setTimeout(() => this.patch({ reaction: '' }), 2800);
        break;
      case 'left': this.leave(); break;
    }
  }
}

export const online = new OnlineClient();
export const useOnline = () => useSyncExternalStore(online.subscribe, online.getState);
