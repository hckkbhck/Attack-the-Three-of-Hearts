import test from 'node:test';
import assert from 'node:assert/strict';
import {alternatives} from '../ai/red/strategy.mjs';
import {redTable} from '../ai/red/protocol.mjs';
import {memory} from '../ai/value/score.mjs';
import {wire} from '../ai/value/wire.mjs';
import {createDeck,cardLabel} from '../engine/core/cards.ts';
import {legalPlays,validateMove} from '../engine/hong3.ts';

test('diamond cannot distinguish the hidden heart holder from the same public observation',()=>{
  const deck=createDeck();
  const o={seat:0,hand:['♦3','♥6','♣J','♠4'].map(label=>deck.find(c=>cardLabel(c)===label)),
    counts:[4,2,3,2,1],round:4,heart:null,diamond:0,opening:false,finish:[],last:null};
  o.actions=legalPlays({...o,turn:0}).map(ids=>({type:'play',ids}));
  const m=memory(),a=alternatives(o,m,0);
  assert.ok(a.length);
  for(const choice of a) {
    assert.equal(choice.x.length,56);
    assert.ok(choice.x.every(Number.isFinite));
    assert.equal(choice.x[4],0);
    assert.equal(validateMove({...o,turn:0},o.actions[choice.i]),null);
  }
  for(const heartOwner of [1,2,3,4]) {
    assert.throws(()=>wire({...o,heartOwner},m,'R'));
    assert.deepEqual(alternatives({...o,heartOwner},m,0),a);
  }
  assert.equal(alternatives({...o,heart:1},m,0)[0].x[4],1);
  assert.deepEqual(alternatives({...o,diamond:2},m,0),[]);
});
test('red trial rotates training focus and balances ordinary opponents',()=>{
  const counts={};
  for(let i=0;i<8;i++) {
    const table=redTable({diamond:1,heartOwner:2},i,'R',false);
    assert.deepEqual(table.styles.slice(1,3),['R','R']);
    assert.equal(table.seat,i%2?1:2);
    counts[table.styles[0]]=(counts[table.styles[0]]??0)+1;
    const solo=redTable({diamond:3,heartOwner:3},i,'R',false);
    assert.equal(solo.styles.filter(s=>s==='R').length,1);
  }
  assert.deepEqual(counts,{D:2,E:2,deep:2,G2:2});
});
