// Adapted from DeskPark packages/protocol/src/index.ts (MIT, solitern).
import type { View } from './engine/hong3';

/**
 * 联机协议：客户端 ⇄ 服务器之间通过 WebSocket 发送 JSON 消息。
 * 服务器是权威方：客户端只发送"意图"（动作），服务器校验后推送各座位各自的视图。
 */

export const PROTOCOL_VERSION = 1;

export type SeatKind = 'empty' | 'human' | 'bot';

export interface SeatInfo {
  kind: SeatKind;
  name?: string;
  playerId?: string;
  connected?: boolean;
  /** 托管中 */
  auto?: boolean;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface RoomSnapshot {
  code: string;
  gameId: string;
  hostId: string;
  status: RoomStatus;
  seats: SeatInfo[];
  /** 观战人数 */
  spectators: number;
  /** 当前对局序号，每次开局 +1 */
  matchNo: number;
}

/** 入座的真人数：掉线、托管的也算，观战的不算 */
export function humanCount(room: Pick<RoomSnapshot, 'seats'>): number {
  return room.seats.filter((s) => s.kind === 'human').length;
}

/** 一条出牌记录：seat 为 null 表示系统消息 */
export interface PlayLogLine {
  seat: number | null;
  text: string;
}

/** 加入 / 重连时补发的出牌记录条数 */
export const PLAY_LOG_SYNC = 120;

/** 控制字符（含 C1） */
// eslint-disable-next-line no-control-regex -- 有意去掉控制字符
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;
/** 零宽、文字方向覆盖等不可见字符：可用来伪装名字（保留表情用的 U+200D） */
const INVISIBLE_CHARS = /[\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

function cleanText(input: unknown, max: number): string {
  if (typeof input !== 'string') return '';
  const s = input
    .replace(CONTROL_CHARS, ' ')
    .replace(INVISIBLE_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...s].slice(0, max).join('');
}

export const NAME_MAX_LENGTH = 12;

/** 清理昵称：过滤控制符与不可见字符，最长 12 个字符；为空时返回空字符串 */
export function cleanPlayerName(input: unknown): string {
  return cleanText(input, NAME_MAX_LENGTH);
}

export type ClientMessage =
  | { t: 'hello'; token: string; name: string; v: number }
  | { t: 'create'; gameId: 'hong3'; seats: number }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'sit'; seat: number }
  | { t: 'bot'; seat: number; add: boolean }
  | { t: 'start' }
  | { t: 'act'; matchNo: number; version: number; action: unknown }
  | { t: 'auto'; on: boolean }
  | { t: 'emote'; emote: string }
  | { t: 'ping' };

export type ServerMessage =
  | { t: 'welcome'; playerId: string; name: string }
  | { t: 'room'; room: RoomSnapshot; you: { seat: number | null; isHost: boolean } }
  | {
      t: 'game';
      matchNo: number;
      version: number;
      seat: number | null;
      view: View;
      /** 各座位行动截止时间（服务器时间戳，毫秒） */
      deadlines: Record<number, number>;
      serverTime: number;
      over: boolean;
      /**
       * 最近一次动作的座位与类型（不含具体内容，避免泄露隐藏信息），
       * log 是这一步产生的出牌记录（只有公开信息）
       */
      last: { seat: number; type: string; log?: PlayLogLine[] } | null;
      /** 加入 / 重连时附带的出牌记录（最近若干条）；平时只靠 last.log 增量追加 */
      log?: PlayLogLine[];
    }
  | { t: 'left' }
  | { t: 'error'; message: string; code?: string }
  | { t: 'emote'; seat: number; emote: string; name: string }
  | { t: 'pong'; serverTime: number };

export const EMOTES = ['👍', '⚡', '🤔', '👆', '🏃', '✋'] as const;

/** 房间号字符集：去掉了容易混淆的 0/O、1/I/L */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 4;

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}
