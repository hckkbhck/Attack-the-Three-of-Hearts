import assert from 'node:assert/strict';
import test from 'node:test';
import {memory,record,act,predict,pressure} from '../ai/value/score.mjs';
import {wire} from '../ai/value/wire.mjs';
import {createDeck,cardLabel} from '../engine/core/cards.ts';
import {legalPlays,validateMove} from '../engine/hong3.ts';
const deck=createDeck();
const card=x=>deck.find(c=>cardLabel(c)===x);
function view(labels) {
  const o={seat:0,hand:labels.map(card),counts:[labels.length,2,3,2,1],round:4,
    heart:1,diamond:3,opening:false,finish:[],last:null};
  o.actions=legalPlays({...o,turn:0}).map(ids=>({type:'play',ids}));
  return o;
}
test('candidate features use current visible data only and produce legal alternatives',()=>{
  const m=memory(),o=view(['♦6','♥6','♣J','♠4']);
  const move=act(o,m,'explore');
  assert.ok(move.options.length);
  for(const a of move.options) {
    assert.equal(a.x.length,68);
    assert.ok(a.x.every(Number.isFinite));
    assert.equal(validateMove({...o,turn:o.seat},o.actions[a.i]),null);
  }
  for(const key of ['hands','seed','score','heartOwner','winner','future']) {
    assert.throws(()=>wire({...o,[key]:1},m,'B'));
    assert.deepEqual(wire(o,{...m,[key]:1},'B'),{o,m,mode:'B'});
  }
});
test('visible pair history, retained control, close and threshold',()=>{
  const m=memory(),o=view(['♦6','♥6']);
  const move=act(o,m,'explore');
  assert.ok(!move.options.length && o.actions[move.i].ids.length===2);
  record(m,o,o.actions[0].ids);
  assert.equal(m.pairs[0],1);
  assert.equal(m.leaders[0],1);
  record(m,{...o,seat:1,last:{}},[]);
  assert.equal(m.passes[1],1);
  const tree=[[0,0.5,1,2],[-1,-2],[-1,3]];
  assert.equal(predict({bias:1,trees:[tree]},[1]),4);
});

test('unseen natural ranks count special threes together; no seat allocation',()=>{
  const m=memory(),o=view(['♠3','♥3','大王']);
  const a=pressure(o,m);
  assert.ok(a.pairs.includes(16));
  m.seen[18]++;
  const b=pressure(o,m);
  assert.ok(!b.pairs.includes(16));
  assert.equal(b.bombs,a.bombs);
  assert.equal(b.pairs.length,a.pairs.length-1);
});
