import assert from 'node:assert/strict';
import test from 'node:test';
import { cardLabel, createDeck, type Card } from '../engine/core/cards';
import { Rng } from '../engine/core/rng';
import { Table } from '../engine/core/table';
import { estimateScores, hong3, legalPlays, validateMove, type Action, type State } from '../engine/hong3';
import { beats, isHeartFive, isHeartThree, pattern, singleValue } from '../engine/hong3/cards';

const deck = createDeck();
const cards = (text: string): Card[] => text ? text.split(' ').map(label => {
  const card = deck.find(c => cardLabel(c) === label);
  assert.ok(card, label);
  return card;
}) : [];
const ids = (text: string) => cards(text).map(c => c.id);
const play = (text: string): Action => ({ type: 'play', ids: ids(text) });
const pass: Action = { type: 'pass' };
const players = (n: number) => Array.from({ length: n }, (_, i) => ({ name: String(i), isBot: true }));
const setup = (n: number, seed = 1, dealer?: number) =>
  hong3.setup({ players: players(n), options: { dealer }, seed });

// 精确构造残局。没有列出的牌视作已打出，第一位先行。
function board(...labels: string[]): State {
  const hands = labels.map(cards);
  const heartOwner = hands.findIndex(h => h.some(isHeartThree));
  const diamond = hands.length > 3 ? hands.findIndex(h => h.some(c => cardLabel(c) === '♦3')) : null;
  assert.ok(heartOwner >= 0 && diamond !== -1);
  return { ...setup(labels.length), hands, opening: false, turn: 0, heartOwner, diamond };
}

function step(state: State, text?: string) {
  return hong3.apply(state, state.turn, text ? play(text) : pass);
}

test('V1 · 仅允许单、对、三炸、四炸、双王，拆牌时按实际张数认定', () => {
  assert.equal(deck.length, 54);
  assert.equal(new Set(deck.map(cardLabel)).size, 54);
  assert.equal(new Set(deck.map(c => c.id)).size, 54);
  for (const text of ['', '♠5 ♠6', '♠5 ♠6 ♠7', '♠5 ♠6 ♠7 ♠8 ♠9', '♠3 ♥3 ♦3 ♠4', '小王 ♠3']) {
    assert.equal(pattern(cards(text), 5), null);
  }
  const threes = cards('♥3 ♠3 ♦3 ♣3');
  assert.deepEqual([1, 2, 3, 4].map(n => pattern(threes.slice(0, n), 5)?.kind),
    ['single', 'pair', 'bomb', 'bomb']);
  assert.equal(pattern(cards('大王 小王'), 3)?.tier, 3);
});

test('V2 · 三种人数完整单张点序，三人局普通 3 同点不互压', () => {
  for (const n of [3, 4, 5]) {
    const middle = n === 5 ? '♠3 ♠4 ♦3' : n === 4 ? '♠3 ♦3 ♠4' : '♠3 ♠4';
    const ordered = cards(`♠5 ♠6 ♠7 ♠8 ♠9 ♠10 ♠J ♠Q ♠K ♠A ♠2 ${middle} ♥3 小王 大王`);
    for (let i = 1; i < ordered.length; i++) {
      assert.ok(singleValue(ordered[i], n) > singleValue(ordered[i - 1], n));
    }
  }
  assert.equal(singleValue(cards('♦3')[0], 3), singleValue(cards('♠3')[0], 3));
});

test('V2、V9.4 · 任意对三都小于对四，同点不比花色；炸弹先比级别再比点数', () => {
  for (const n of [3, 4, 5]) {
    const wins = (a: string, b: string) => beats(pattern(cards(a), n)!, pattern(cards(b), n)!);
    for (const pair of ['♠3 ♣3', '♥3 ♣3', '♥3 ♠3', '♥3 ♦3', '♦3 ♠3', '♦3 ♣3']) {
      assert.ok(wins('♠4 ♣4', pair));
      assert.ok(wins(pair, '♠2 ♥2'));
      assert.ok(!wins(pair, '♠3 ♣3'));
    }
    assert.ok(wins('♥A ♠A', '♦K ♥K'));
    assert.ok(wins('♣4 ♦4 ♥4', '♥3 ♦3 ♣3'));
    assert.ok(wins('♠5 ♥5 ♣5 ♦5', '♠4 ♥4 ♣4'));
    assert.ok(wins('♠6 ♥6 ♣6', '♠5 ♥5 ♣5'));
    assert.ok(wins('♠A ♥A ♣A ♦A', '♠K ♥K ♣K ♦K'));
    assert.ok(wins('大王 小王', '♠4 ♥4 ♣4 ♦4'));
    assert.ok(wins('♠5 ♥5 ♣5', '大王'));
    assert.ok(wins('♠5 ♥5 ♣5', '♥4 ♦4'));
  }
});

test('V3、V5.1 · 逐张逆时针发完，起点可随机或指定，♥5 决定首出', () => {
  assert.throws(() => setup(2));
  assert.throws(() => setup(6));
  for (const n of [3, 4, 5]) {
    assert.throws(() => setup(n, 0, n));
    assert.throws(() => setup(n, 0, 0.5));
    assert.equal(new Set(Array.from({ length: 64 }, (_, seed) => setup(n, seed).dealer)).size, n);
    for (let dealer = 0; dealer < n; dealer++) {
      const state = setup(n, 72, dealer);
      assert.equal(state.dealer, dealer);
      assert.deepEqual(state.hands.map(h => h.length).sort(), n === 3 ? [18, 18, 18]
        : n === 4 ? [13, 13, 14, 14] : [10, 11, 11, 11, 11]);
      new Rng(72).shuffle(createDeck()).forEach((card, i) => {
        assert.ok(state.hands[(dealer + i) % n].some(c => c.id === card.id));
      });
      assert.ok(state.hands[state.turn].some(isHeartFive));
      for (const hand of state.hands) {
        assert.ok(hand.every((c, i) => !i || singleValue(hand[i - 1], n) >= singleValue(c, n)));
      }
    }
  }
});

test('V4 · 各自仅见自己的手牌，观战者无手牌；四、五人局自动公示 ♦3', () => {
  for (const n of [3, 4, 5]) {
    const state = setup(n);
    const spectator = hong3.view(state, null);
    assert.deepEqual(spectator.hand, []);
    assert.equal(spectator.heart, null);
    assert.equal(spectator.redSeats, null);
    assert.equal(spectator.scores, null);
    for (const key of ['seed', 'hands', 'heartOwner']) assert.ok(!(key in spectator));
    assert.equal(spectator.diamond,
      n === 3 ? null : state.hands.findIndex(h => h.some(c => cardLabel(c) === '♦3')));
    for (const [seat, hand] of state.hands.entries()) {
      const v = hong3.view(state, seat);
      assert.deepEqual(v, { ...spectator, seat, hand });
      v.hand[0].rank = -1;
      assert.notEqual(hand[0].rank, -1);
    }
  }
});

test('V4.4、V9.6 · ♥3 随单张、对子、三张或四张炸弹亮明，之后持续公开', () => {
  for (const text of ['♥3', '♥3 ♣3', '♥3 ♣3 ♦3', '♥3 ♣3 ♦3 ♠3']) {
    const state = board('♥3 ♣3 ♦3 ♠3 ♣6', '♠6', '♦6');
    const next = step(state, text);
    assert.equal(hong3.view(next, null).heart, 0);
    assert.equal(step(step(next)).heart, 0);
    assert.equal(state.heart, null);
    const logs = hong3.describe!(state, next, 0, play(text));
    assert.deepEqual(logs, [{ seat: 0, text }]);
  }
});

test('V5 · 首手可含 ♥5 的所有组合均可选，不能跳过、冒牌、重复出牌或越位', () => {
  const state = { ...board('♥5 ♠5 ♣5 ♦5 ♠6 ♠7 ♥7', '♥3', '♦6'), opening: true };
  const view = hong3.view(state, 0);
  for (const text of ['♥5', '♥5 ♠5', '♥5 ♣5 ♦5', '♠5 ♣5 ♦5 ♥5']) {
    assert.equal(validateMove(view, play(text)), null);
    assert.equal(step(state, text).opening, false);
  }
  const hints = legalPlays(view);
  assert.equal(hints.length, 8);
  assert.ok(hints.every(hint => hint.includes(ids('♥5')[0])));
  assert.deepEqual(legalPlays(hong3.view(state, 2)), []);
  assert.ok(hong3.validate(state, 1, play('♥5')));
  for (const bad of [pass, play('♠6'), play('♠7 ♥7'), play('♥5 ♥5'), play('♥5 ♠6'), play('♥3'),
    null, {}, { type: 'bid' }, { type: 'play', ids: '1' }, { type: 'play', ids: [] }]) {
    assert.ok(hong3.validate(state, 0, bad as Action));
    assert.throws(() => hong3.apply(state, 0, bad as Action));
  }
});

test('V6 · 跳过者能再跟，牌权回到最高者后无需自压，新轮首出不能跳过', () => {
  let state = board('♠6 ♣10 ♥3', '♠J ♠5', '♠8 ♥6 ♣7 ♠7');
  state = step(state, '♠6');
  assert.equal(state.turn, 1);
  state = step(state);
  assert.ok(hong3.validate(state, 2, play('♥6')));
  assert.ok(hong3.validate(state, 2, play('♣7 ♠7')));
  state = step(state, '♠8');
  state = step(state, '♣10');
  state = step(state, '♠J');
  assert.equal(state.round, 1);
  state = step(step(state));
  assert.equal(state.round, 2);
  assert.equal(state.turn, 1);
  assert.equal(state.last, null);
  assert.ok(hong3.validate(state, 1, pass));
  assert.equal(hong3.validate(state, 1, play('♠5')), null);
});

test('V6.3、V6.4、V9.5 · 炸弹接管后，单、对都不能再接，连续炸后正常换轮', () => {
  let state = board('♠8 ♠5', '♠3 ♥3 ♣3 ♦8', '♠4 ♥4 ♣4 ♠A ♥A');
  state = step(step(state, '♠8'), '♠3 ♥3 ♣3');
  assert.ok(hong3.validate(state, 2, play('♠A')));
  assert.ok(hong3.validate(state, 2, play('♠A ♥A')));
  assert.deepEqual(legalPlays(hong3.view(state, 2)), [ids('♠4 ♥4 ♣4')]);
  state = step(state, '♠4 ♥4 ♣4');
  state = step(step(state));
  assert.equal(state.turn, 2);
  assert.equal(state.last, null);
  assert.equal(hong3.validate(state, 2, play('♠A ♥A')), null);
});

test('V7 · 末手出完后所有剩余玩家均须回应，直到全过才由下家开新轮', () => {
  let state = step(board('♠7', '♥3 ♦6', '♠8 ♠6'), '♠7');
  assert.deepEqual(state.finish, [0]);
  assert.equal(state.turn, 1);
  assert.ok(hong3.validate(state, 1, play('♦6')));
  state = step(state);
  assert.equal(state.turn, 2);
  assert.equal(state.last?.seat, 0);
  assert.ok(hong3.validate(state, 2, play('♠6')));
  const raised = step(state, '♠8');
  assert.equal(raised.turn, 1);
  assert.equal(raised.last?.seat, 2);
  state = step(state);
  assert.equal(state.turn, 1);
  assert.equal(state.last, null);
  assert.ok(hong3.validate(state, 0, pass));
});

test('V7.4、V8.3 · 下家已脱局则连续跳过，双方各脱一人仍须继续', () => {
  let state = board('♠5', '♥3', '♦3 ♠6', '♠7');
  state = step(state, '♠5');
  state = step(state, '♥3');
  assert.deepEqual(state.finish, [0, 1]);
  assert.equal(state.winner, null);
  assert.equal(state.turn, 2);
  state = step(step(state));
  assert.equal(state.turn, 2);
  state = step(state, '♠6');
  state = step(state);
  assert.equal(state.turn, 2);
  assert.equal(state.round, 3);
});

test('V8 · 阵营全脱立即结束，另一方未脱局者不虚构名次，试算正负与顺序一致', () => {
  let state = step(board('♥3', '♠5', '♦3', '♠6'), '♥3');
  assert.equal(estimateScores(state), null);
  state = step(step(step(state)));
  state = step(state, '♠5');
  state = step(state, '♦3');
  assert.equal(state.winner, 'red');
  assert.deepEqual(state.finish, [0, 1, 2]);
  assert.deepEqual(estimateScores(state), [18, -13, 10, -15]);
  assert.deepEqual(hong3.activeSeats(state), []);
  assert.ok(hong3.validate(state, state.turn, pass));
  const end = step(step(board('♠5', '♠6', '♥3'), '♠5'), '♠6');
  assert.equal(end.winner, 'other');
  assert.equal(end.heart, null);
  assert.deepEqual(hong3.view(end, null).redSeats, [2]);
  assert.deepEqual(estimateScores(end), [9, 9, -18]);
});

test('V4.2、V9.3 · 双三在同一人手中，1 对 3 和 1 对 4 都可单人获胜', () => {
  for (const n of [4, 5]) {
    const state = step(board(...['♥3 ♦3', '♠6', '♠7', '♠8', '♠9'].slice(0, n)), '♥3 ♦3');
    assert.equal(state.winner, 'red');
    assert.deepEqual(hong3.view(state, null).redSeats, [0]);
    assert.equal(estimateScores(state)![0], n === 5 ? 8 : 9 * (n - 1));
  }
});

test('人机只用手牌及公开信息，保留炸弹，已知队友领牌时让牌，有机会直接脱局', () => {
  const state = step(board('♦5 ♦3', '♥3 ♣6 ♥6 ♠6 ♠7', '♣8 ♠8', '♠9'), '♦5');
  const v = hong3.view(state, 1);
  assert.deepEqual(legalPlays(v)[0], ids('♠7'));
  assert.deepEqual(hong3.bot(v, 1, new Rng(0)), pass);
  const end = step(board('♦5 ♦3', '♥3', '♣8 ♠8', '♠9'), '♦5');
  assert.deepEqual(hong3.bot(hong3.view(end, 1), 1, new Rng(0)), play('♥3'));
});

for (const n of [3, 4, 5]) {
  test(`V9 · ${n} 人桌 120 个种子跑完整局，核对牌数守恒、身份、胜负及下局发牌起点`, () => {
    const outcomes = new Set<string>();
    for (let seed = 0; seed < 120; seed++) {
      const table = new Table(hong3, players(n), {}, { seed, manual: true });
      const played = new Set<number>();
      const initial = table.state;
      const red = initial.hands.map((h, i) => h.some(isHeartThree) || i === initial.diamond);
      const redCount = red.filter(Boolean).length;
      assert.equal(initial.heartOwner, initial.hands.findIndex(h => h.some(isHeartThree)));
      while (!table.isOver()) {
        assert.ok(table.version < 54 * n, '一手最多有 n-1 次跳过');
        const current = table.state;
        assert.ok(current.hands[current.turn].length);
        const action = table.botAction(current.turn) as Action;
        assert.equal(table.act(current.turn, action), null);
        const next = table.state;
        if (action.type === 'play') {
          for (const id of action.ids) {
            assert.ok(!played.has(id));
            played.add(id);
          }
        }
        const v = table.view(null);
        assert.equal(v.heart, played.has(ids('♥3')[0]) ? initial.heartOwner : null);
        assert.equal(v.counts.reduce((a, b) => a + b, 0) + played.size, 54);
        const redOut = next.hands.every((h, i) => !red[i] || !h.length);
        const otherOut = next.hands.every((h, i) => red[i] || !h.length);
        assert.equal(next.winner, n === 5 && (redOut || otherOut) && red[next.finish[0]] !== redOut ? 'draw' : redOut ? 'red' : otherOut ? 'other' : null);
      }
      const result = table.view(null);
      assert.equal(result.scores!.reduce((a, b) => a + b, 0), 0);
      assert.equal(result.redSeats!.length, redCount);
      assert.deepEqual(result.redSeats!.map(i => red[i]), Array(redCount).fill(true));
      assert.equal(setup(n, seed + 1, (result.finish[0] + 1) % n).dealer, (result.finish[0] + 1) % n);
      outcomes.add(`${redCount}-${result.winner}`);
      table.dispose();
    }
    assert.ok(outcomes.has('1-red') && outcomes.has('1-other'));
    if (n !== 3) assert.ok(outcomes.has('2-red') && outcomes.has('2-other'));
  });
}

test('五人平局立即终止，已脱局败方也扣分，双三败固定扣四', () => {
  const draw = step(step(step(board('♠5','♦3','♥3','♠6','♠7'),'♠5'),'♦3'),'♥3');
  assert.equal(draw.winner, 'draw');
  assert.deepEqual(hong3.activeSeats(draw), []);
  assert.ok(hong3.isOver(draw));
  assert.deepEqual(estimateScores(draw), [0,0,0,0,0]);
  const ordinary = step(step(step(board('♠5','♠6','♠7','♥3','♦3'),'♠5'),'♠6'),'♠7');
  assert.deepEqual(estimateScores(ordinary), [3,3,3,-6,-3]);
  const solo = step(step(step(step(board('♠5','♠6','♠7','♠8','♥3 ♦3'),'♠5'),'♠6'),'♠7'),'♠8');
  assert.deepEqual(estimateScores(solo), [1,1,1,1,-4]);
  const red = step(board('♦3','♠5','♥3','♠6','♠7'),'♦3');
  const lead = step(step(step(step(red))));
  assert.deepEqual(estimateScores(step(step(lead,'♠5'),'♥3')), [2,-2,4,-2,-2]);
});

test('托管与重连不重置截止时间，迟到动作被拒绝', () => {
  const t = new Table(hong3, players(5).map(p=>({...p,isBot:false})), {}, {humanTimeoutMs:20000});
  t.start();
  const seat=t.state.turn;
  const due=t.deadlines[seat];
  assert.ok(due>Date.now()+19000 && due<=Date.now()+20000);
  t.deadlines[seat]=due-5000;
  t.setAuto(seat,true);
  t.setAuto(seat,false);
  t.setConnected(seat,false);
  t.setConnected(seat,true);
  assert.equal(t.deadlines[seat],due-5000);
  t.deadlines[seat]=Date.now()-1;
  assert.equal(t.act(seat,t.botAction(seat)),'已超时');
  assert.equal(t.version,0);
  t.dispose();
});

test('五人双三平局优先，♥3 先脱局仍需为全队败局扣双份', () => {
  const tied = step(step(board('♠5 ♥5','♥3 ♦3','♠6','♠7','♠8'),'♠5 ♥5'),'♥3 ♦3');
  assert.equal(tied.winner,'draw');
  assert.deepEqual(estimateScores(tied),[0,0,0,0,0]);
  const s=step(step(board('♠5','♥3','♠6','♠7','♦3'),'♠5'),'♥3');
  const next=step(step(step(s)));
  const end=step(step(next,'♠6'),'♠7');
  assert.deepEqual(end.finish,[0,1,2,3]);
  assert.equal(end.winner,'other');
  assert.deepEqual(estimateScores(end),[1,-2,1,1,-1]);
});
