import { cardLabel, createDeck, pickCards, removeCards, sortCards, type Card } from './core/cards';
import { Rng } from './core/rng';
import type { GameDefinition, PlayLogLine, SetupContext } from './core/types';
import { beats, combinations, isHeartFive, isHeartThree, pattern, singleValue } from './hong3/cards';

export type Options = { dealer?: number };
export type Action = { type: 'play'; ids: number[] } | { type: 'pass' };

interface Board {
  dealer: number;
  turn: number;
  opening: boolean;
  round: number;
  last: { seat: number; cards: Card[] } | null;
  finish: number[];
  heart: number | null; // ♥3 实际打出时才公开
  diamond: number | null;
  winner: 'red' | 'other' | 'draw' | null;
}

export interface State extends Board {
  hands: Card[][];
  heartOwner: number;
}

export interface View extends Board {
  seat: number | null;
  hand: Card[];
  counts: number[];
  redSeats: number[] | null;
  scores: number[] | null;
}

function setup({ players, seed, options }: SetupContext<Options>): State {
  const n = players.length;
  if (n < 3 || n > 5) throw new RangeError('捣红三需要 3 至 5 人');
  const rng = new Rng(seed);
  const dealer = options.dealer ?? rng.int(n);
  if (!Number.isInteger(dealer) || dealer < 0 || dealer >= n) throw new RangeError('发牌起点无效');
  const hands = players.map((): Card[] => []);
  rng.shuffle(createDeck()).forEach((card, i) => hands[(dealer + i) % n].push(card));
  return {
    hands: hands.map(hand => sortCards(hand, card => singleValue(card, n))),
    dealer,
    turn: hands.findIndex(hand => hand.some(isHeartFive)),
    opening: true,
    round: 1,
    last: null,
    finish: [],
    heartOwner: hands.findIndex(hand => hand.some(isHeartThree)),
    heart: null,
    diamond: n === 3 ? null : hands.findIndex(hand => hand.some(c => c.rank === 3 && c.suit === 'D')),
    winner: null,
  };
}

function isRed(state: State, seat: number): boolean {
  return seat === state.heartOwner || seat === state.diamond;
}

/**
 * 三四人 尚未确定公式。仅用于结算页试算，不影响胜负，不累计。
 * 各对敌方座位单独结算，胜者先走完时多计一份，未脱局者排在最后。
 */
export function estimateScores(state: State): number[] | null {
  if (!state.winner) return null;
  const scores = state.hands.map(() => 0);
  const weight = (i: number) => i === state.heartOwner ? 3 : i === state.diamond ? 2 : 1;
  const place = (i: number) => state.finish.includes(i) ? state.finish.indexOf(i) : Infinity;
  const won = (i: number) => isRed(state, i) === (state.winner === 'red');
  if (state.winner === 'draw') return scores;
  if (scores.length === 5) {
    if (state.heartOwner === state.diamond) {
      return scores.map((_, i) => state.winner === 'red'
        ? (isRed(state, i) ? 8 : -2) : (isRed(state, i) ? -4 : 1));
    }
    const units = (i: number) => i === state.heartOwner ? 2 : 1;
    const base = state.hands.reduce((sum, hand, i) =>
      sum + (!won(i) && hand.length ? units(i) : 0), 0);
    return scores.map((_, i) => (won(i) ? base : -base) * units(i));
  }
  for (const winner of scores.keys()) {
    if (!won(winner)) continue;
    for (const loser of scores.keys()) {
      if (won(loser)) continue;
      const amount = weight(winner) * weight(loser) * (place(winner) < place(loser) ? 3 : 2);
      scores[winner] += amount;
      scores[loser] -= amount;
    }
  }
  return scores;
}

function view(state: State, seat: number | null): View {
  // 逐个列出公开字段，避免日后增加的私有字段被意外发送给其他座位或观战者。
  const { turn, dealer, opening, last, round, heart, diamond, finish, winner } = state;
  const copy = (cards: Card[]) => cards.map(c => ({ ...c }));
  return {
    seat, turn, dealer, opening, round, heart, diamond, winner,
    last: last && { seat: last.seat, cards: copy(last.cards) },
    finish: [...finish],
    hand: seat === null ? [] : copy(state.hands[seat] ?? []),
    counts: state.hands.map(hand => hand.length),
    redSeats: winner ? state.hands.map((_, i) => i).filter(i => isRed(state, i)) : null,
    scores: estimateScores(state),
  };
}

export function validateMove(v: View, action: Action): string | null {
  if (v.winner) return '本局已结束';
  if (v.seat !== v.turn || !v.hand.length) return '还没轮到你';
  if (!action || typeof action !== 'object' || Array.isArray(action)) return '无效操作';
  if (action.type === 'pass') return v.last ? null : '首出不能跳过';
  if (action.type !== 'play' || !Array.isArray(action.ids)) return '无效操作';
  if (!action.ids.length || action.ids.length > 4) return '请选择 1 至 4 张牌';
  const cards = pickCards(v.hand, action.ids);
  if (!cards) return '手牌中没有这些牌或重复选牌';
  if (v.opening && !cards.some(isHeartFive)) return '开局首手必须包含 ♥5';
  const play = pattern(cards, v.counts.length);
  if (!play) return '只能出单张、对子或炸弹';
  if (v.last) {
    const last = pattern(v.last.cards, v.counts.length)!;
    if (!beats(play, last)) {
      return last.kind === 'bomb' ? '需要更大的炸弹' : '需要更大的同型牌或炸弹';
    }
  }
  return null;
}

function nextActive(hands: Card[][], seat: number): number {
  for (let i = 1; i <= hands.length; i++) {
    const next = (seat + i) % hands.length;
    if (hands[next].length) return next;
  }
  throw new Error('没有在局玩家');
}

function apply(state: State, seat: number, action: Action): State {
  const error = validateMove(view(state, seat), action);
  if (error) throw new Error(error);
  if (action.type === 'pass') {
    const turn = nextActive(state.hands, seat);
    const owner = state.last!.seat;
    // 仅在跳过之后判断是否绕回。出完的人不再占位，其下家仍必须先跟一次牌。
    const leader = state.hands[owner].length ? owner : nextActive(state.hands, owner);
    if (turn === leader) return { ...state, turn, last: null, round: state.round + 1 };
    return { ...state, turn };
  }
  const cards = pickCards(state.hands[seat], action.ids)!;
  const hands = [...state.hands];
  hands[seat] = removeCards(hands[seat], action.ids)!;
  const next: State = { ...state, hands, opening: false, last: { seat, cards } };
  if (cards.some(isHeartThree)) next.heart = seat;
  if (!hands[seat].length) {
    next.finish = [...state.finish, seat];
    const red = isRed(next, seat);
    if (hands.every((hand, i) => !hand.length || isRed(next, i) !== red)) {
      next.winner = hands.length === 5 && isRed(next, next.finish[0]) !== red ? 'draw' : red ? 'red' : 'other';
      return next;
    }
  }
  next.turn = nextActive(hands, seat);
  return next;
}

/** 所有可出的组合，按收尾、保留整组、从小到大的次序提示。 */
export function legalPlays(v: View): number[][] {
  if (v.winner || v.seat !== v.turn) return [];
  const n = v.counts.length;
  const last = v.last && pattern(v.last.cards, n);
  const moves = [];
  for (const { cards, group } of combinations(v.hand)) {
    if (v.opening && !cards.some(isHeartFive)) continue;
    const play = pattern(cards, n)!;
    if (last && !beats(play, last)) continue;
    const split = cards.length < group.length;
    const splitBomb = split && pattern(group, n)!.kind === 'bomb';
    const priority = cards.length === v.hand.length ? 0
      : splitBomb ? 4 : play.kind === 'bomb' ? 3 : split ? 2 : 1;
    moves.push({ ids: cards.map(c => c.id), priority, play, reveal: cards.some(isHeartThree) });
  }
  moves.sort((a, b) => a.priority - b.priority || a.play.tier - b.play.tier
    || a.play.value - b.play.value || Number(a.reveal) - Number(b.reveal));
  return moves.map(m => m.ids);
}

function bot(v: View, seat: number): Action {
  const ids = legalPlays(v)[0];
  if (!ids) return { type: 'pass' };
  if (v.last && ids.length !== v.hand.length) {
    // 仅用公开信息和自己的牌判断队友，♥3 尚未亮明时不能偷看其他人的阵营。
    const heart = v.heart ?? (v.hand.some(isHeartThree) ? seat : null);
    const red = (i: number) => i === heart || i === v.diamond;
    if (heart !== null && red(seat) === red(v.last.seat)) return { type: 'pass' };
  }
  return { type: 'play', ids };
}

function describe(prev: State, next: State, seat: number, action: Action): PlayLogLine[] {
  const text = action.type === 'pass' ? '不出' : next.last!.cards.map(cardLabel).join(' ');
  const lines: PlayLogLine[] = [{ seat, text }];
  if (next.finish.length > prev.finish.length) lines.push({ seat, text: `第 ${next.finish.length} 位脱局` });
  if (next.round !== prev.round) lines.push({ seat: null, text: `第 ${next.round} 轮` });
  if (next.winner) lines.push({ seat: null, text: next.winner === 'draw' ? '平局' : next.winner === 'red' ? '红桃三阵营胜' : '对方阵营胜' });
  return lines;
}

export const hong3: GameDefinition<State, Action, View, Options> = {
  meta: {
    id: 'hong3', name: '捣红三', nameEn: 'Attack the Three of Hearts', category: 'poker',
    tagline: '红桃五先出，阵营全员脱局即结算',
    minPlayers: 3, maxPlayers: 5, defaultPlayers: 4, botDelayMs: [550, 900],
    rules: [
      '一副 54 张牌逆时针发完。持 ♥5 者先出，第一手必须带 ♥5。',
      '三人局 ♥3 独自一方。四、五人局 ♦3 开局亮明，与 ♥3 一方，双三同人则单独一方。♥3 打出才亮明。',
      '单张从小到大为 5 至 A、2、普通 3、4、♥3、小王、大王。♦3 在三人局等同普通 3，四人局介于普通 3 和 4 之间，五人局介于 4 和 ♥3 之间。',
      '只出单张、对子和炸弹。同型需更大，任何对 3 都小于对 4。炸弹可压普通牌，三张炸小于四张炸，双王最大。同级比点数。',
      '可以跳过后再跟。其余人全过，最后出牌者开新轮，若已脱局则由下一位仍在局者开新轮。任一阵营全员脱局即结算。五人首位脱局者若属另一方则平局，否则全脱方胜。',
    ],
  },
  defaultOptions: {},
  optionFields: [],
  setup,
  activeSeats: state => state.winner ? [] : [state.turn],
  validate: (state, seat, action) => validateMove(view(state, seat), action),
  apply,
  view,
  isOver: state => state.winner !== null,
  bot,
  describe,
};
