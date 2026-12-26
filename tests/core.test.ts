import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, pickCards, removeCards, cardLabel } from '../engine/core/cards';
import { Rng } from '../engine/core/rng';

test('实体牌 ID、大小王和同一副牌的随机次序', () => {
  const deck = createDeck();
  assert.equal(deck.length, 54);
  assert.equal(new Set(deck.map(cardLabel)).size, 54);
  assert.deepEqual(deck.slice(-2).map(cardLabel), ['小王', '大王']);
  const ids = deck.map(c => c.id);
  assert.equal(new Set(ids).size, 54);
  assert.deepEqual(new Rng(131).shuffle([...ids]), new Rng(131).shuffle([...ids]));
  assert.notDeepEqual(new Rng(131).shuffle([...ids]), ids);
});

test('取牌与删牌拒绝重复和缺失 ID 且不修改手牌', () => {
  const hand = createDeck().slice(0, 5);
  for (const fn of [pickCards, removeCards]) {
    assert.equal(fn(hand, [1, 1]), null);
    assert.equal(fn(hand, [1, 10]), null);
  }
  assert.deepEqual(pickCards(hand, [2, 1]), [hand[2], hand[1]]);
  assert.deepEqual(removeCards(hand, [2, 1]), [hand[0], ...hand.slice(3)]);
  assert.equal(hand.length, 5);
});
