import { BIG_JOKER, SMALL_JOKER, type Card } from '../core/cards';

export const isHeartFive = (card: Card) => card.suit === 'H' && card.rank === 5;
export const isHeartThree = (card: Card) => card.suit === 'H' && card.rank === 3;

// 保留 DeskPark 的自然点数，特殊三只改变单张大小。对子与炸弹一律按原点数分组。
function rankValue(rank: number): number {
  return rank <= 4 ? rank + 13 : rank;
}

export function singleValue(card: Card, players: number): number {
  if (card.rank === BIG_JOKER) return 21;
  if (card.rank === SMALL_JOKER) return 20;
  if (isHeartThree(card)) return 19;
  if (card.rank === 3 && card.suit === 'D') {
    if (players === 5) return 18;
    if (players === 4) return 16.5;
  }
  return rankValue(card.rank);
}

export type Pattern = {
  kind: 'single' | 'pair' | 'bomb';
  tier: 0 | 1 | 2 | 3; // 普通、三张炸、四张炸、双王
  value: number;
};

/** 调用者先用 pickCards 校验牌 ID 和归属。 */
export function pattern(cards: Card[], players: number): Pattern | null {
  const n = cards.length;
  if (!n || n > 4) return null;
  const first = cards[0];
  if (n === 1) return { kind: 'single', tier: 0, value: singleValue(first, players) };
  if (n === 2 && cards.every(c => c.suit === 'J') && first.rank !== cards[1].rank) {
    return { kind: 'bomb', tier: 3, value: 0 };
  }
  if (first.suit === 'J' || !cards.every(c => c.rank === first.rank)) return null;
  const value = rankValue(first.rank);
  if (n === 2) return { kind: 'pair', tier: 0, value };
  return { kind: 'bomb', tier: n === 3 ? 1 : 2, value };
}

export function beats(play: Pattern, last: Pattern): boolean {
  if (play.tier !== last.tier) return play.tier > last.tier;
  return play.kind === last.kind && play.value > last.value;
}

/**
 * 每组最多四张，枚举所有非空子集。两张王放在同一组。
 * 同点不同花色必须逐一保留，才能选择是否带 ♥5、是否亮 ♥3。
 */
export function* combinations(hand: Card[]) {
  const groups = new Map<number, Card[]>();
  for (const card of hand) {
    const key = card.suit === 'J' ? 0 : card.rank;
    const group = groups.get(key) ?? [];
    group.push(card);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    for (let mask = 1; mask < 1 << group.length; mask++) {
      const cards = group.filter((_, index) => mask & (1 << index));
      yield { cards, group };
    }
  }
}
