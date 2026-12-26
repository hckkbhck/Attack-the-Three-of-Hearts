import test from 'node:test';
import assert from 'node:assert/strict';
import {lineup} from '../ai/league/protocol.mjs';
import {play} from '../ai/league/strategy.mjs';
import {memory} from '../ai/value/score.mjs';
import {createDeck,cardLabel} from '../engine/core/cards.ts';
import {legalPlays,validateMove} from '../engine/hong3.ts';
import {wire} from '../ai/value/wire.mjs';

test('league: seats and previous opponents balanced without encoding identities in the observation',()=>{
  const seen=new Set();
  for(let i=0;i<25;i++) {
    const a=lineup(i,'explore',false);
    assert.equal(a.styles[a.seat],'explore');
    assert.equal(a.styles.length,5);
    seen.add(a.seat+','+a.pool);
    if(a.pool===1) assert.equal(lineup(i,'explore',true).styles.filter(x=>x==='previous').length,4);
  }
  assert.equal(seen.size,25);
});
test('league: public-only options remain legal, no experimental features leak in',()=>{
  const deck=createDeck();
  const o={seat:0,hand:['♦6','♥6','♣J','♠4'].map(label=>deck.find(c=>cardLabel(c)===label)),
    counts:[4,2,3,2,1],round:4,heart:1,diamond:3,opening:false,finish:[],last:null};
  o.actions=legalPlays({...o,turn:0}).map(ids=>({type:'play',ids}));
  const m=memory(),models={C:{features:68,bias:0,trees:[],margin:.12}};
  const move=play(o,m,'explore',models);
  assert.ok(move.options.length);
  for(const a of move.options) {
    assert.equal(a.x.length,96);
    assert.ok(a.x.every(Number.isFinite));
    assert.equal(validateMove({...o,turn:0},o.actions[a.i]),null);
  }
  for(const k of ['pool','hands','scores','seed','winner','future']) assert.throws(()=>wire({...o,[k]:0},m,'C'));
});

test('a non-improving model preserves its frozen reference in eligible states',()=>{
  const deck=createDeck();
  const o={seat:0,hand:['♠8','♠J','♠4'].map(label=>deck.find(c=>cardLabel(c)===label)),
    counts:[3,1,2,3,4],round:1,heart:3,diamond:3,opening:false,last:null,finish:[]};
  o.actions=legalPlays({...o,turn:0}).map(ids=>({type:'play',ids}));
  const m=memory(),models={C:{trees:[],features:68,bias:0,margin:.12},previous:{trees:[],bias:-1,margin:.16}};
  const expected=play(o,m,'C',models).i;
  assert.equal(play(o,m,'previous',models).i,expected);
  assert.equal(play(o,m,'explore',models).i,expected);
});

import {options} from '../ai/guard/strategy.mjs';
test('guard: only public double-three changes the solo flag, red seats excluded',()=>{
  const deck=createDeck();
  const o={seat:0,hand:['♦6','♥6','♣J','♠4'].map(label=>deck.find(c=>cardLabel(c)===label)),
    counts:[4,2,3,2,1],round:4,heart:null,diamond:3,opening:false,finish:[],last:null};
  o.actions=legalPlays({...o,turn:0}).map(ids=>({type:'play',ids}));
  for(const heart of [null,3]) {
    const choices=options({...o,heart},memory(),0);
    assert.ok(choices.length);
    for(const a of choices) {
      assert.equal(a.x.length,61);
      assert.ok(a.x.every(Number.isFinite));
      assert.equal(a.x[0],Number(heart===3));
      assert.equal(validateMove({...o,turn:0},o.actions[a.i]),null);
    }
  }
  assert.deepEqual(options({...o,diamond:0},memory(),0),[]);
  assert.deepEqual(options({...o,heart:0},memory(),0),[]);
  assert.deepEqual(options({...o,hand:[deck.find(c=>cardLabel(c)==='♥3')]},memory(),0),[]);
  assert.equal(lineup(5,'explore',false,true).styles.filter(s=>s==='D').length,4);
});
