import test from 'node:test';
import assert from 'node:assert/strict';
import {fit,update,summary,decide} from '../ai/history/model.mjs';
import {hong3} from '../engine/hong3.ts';
import {observe} from '../ai/policy.mjs';
import {createDeck,cardLabel} from '../engine/core/cards.ts';
test('public stream counts only completed one-card responses and clears trick context',()=>{
  const h=summary(),c=Array(272).fill(0);
  const id=createDeck().find(x=>cardLabel(x)==='♠5').id;
  update(h,0,1,[id],2,4,c);
  update(h,4,1,[],1,4,c);
  assert.equal(h.cap[4],5);
  update(h,1,2,[id],1,4,c);
  assert.equal(c.reduce((a,b)=>a+b),1);
  assert.ok(fit(c).every(x=>x>0 && x<1));
});
test('opponent private cards cannot affect history policy packet or decision',()=>{
  const model=fit(Array(272).fill(0));
  const s=hong3.setup({players:Array(5).fill({}),options:{},seed:42});
  const o=observe(s);
  const [a,b]=s.hands.filter((_,i)=>i!==s.turn && i!==s.heartOwner && i!==s.diamond);
  [a[0],b[0]]=[b[0],a[0]];
  const h=summary();
  assert.deepEqual(observe(s),o);
  assert.deepEqual(Object.keys(h).sort(),['cap','high','last','round']);
  assert.equal(decide(o,h,'history',model),decide(observe(s),h,'history',model));
});

import {packet} from '../ai/history/packet.mjs';
test('seat wire rejects extra fields on observations, cards and actions',()=>{
  const o={seat:0,hand:[createDeck()[0]],counts:[1,1,1,1,1],round:1,last:null,
    diamond:1,heart:null,finish:[],opening:false,actions:[{type:'play',ids:[0]}]};
  const h=summary();
  assert.deepEqual(JSON.parse(packet(o,h,'v5')),{o,h,mode:'v5'});
  for(const extra of ['seed','hands','winner','scores','heartOwner','future'])
    assert.throws(()=>packet({...o,[extra]:1},h,'v5'));
  assert.throws(()=>packet({...o,hand:[{...o.hand[0],hidden:1}]},h,'v5'));
  assert.throws(()=>packet({...o,actions:[{...o.actions[0],hidden:1}]},h,'v5'));
});

test('protect a one-card threat behind a teammate only when the public risk is high',()=>{
  const card=label=>createDeck().find(c=>cardLabel(c)===label);
  const hand=['♠8','大王','♣J'].map(card);
  const o={seat:3,hand,counts:[4,3,7,3,1],round:5,last:{seat:0,cards:[card('♠5')]},
    diamond:4,heart:4,finish:[],opening:false,
    actions:[...hand.map(c=>({type:'play',ids:[c.id]})),{type:'pass'}]};
  const model=Array.from({length:136},(_,i)=>i%17<10?.92:.02);
  const h=summary();
  assert.equal(decide(o,h,'v5',[]),3);
  assert.equal(decide(o,h,'history',model),1);
  h.cap[4]=5;
  assert.equal(decide(o,h,'history',model),3);
});
