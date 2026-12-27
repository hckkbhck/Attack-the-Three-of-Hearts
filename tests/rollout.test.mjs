import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../ai/value/deal.mjs';
import {memory,record} from '../ai/value/score.mjs';
import {observe,choose} from '../ai/policy.mjs';
import {hong3} from '../engine/hong3.ts';
import {worlds} from '../ai/neural/belief.mjs';
import {hypothetical,compare,finish} from '../ai/rollout/play.mjs';
import {wire} from '../ai/value/wire.mjs';

test('same public packet under a change to hidden assignments gives identical complete rollouts',()=>{
  let s=start([2,Array.from({length:54},(_,i)=>i*17%54)]);
  const m=memory();
  let checked=0;
  while(!s.winner) {
    const o=observe(s),a=o.actions[choose(o,'rule')];
    if(!o.opening&&o.actions.length>1&&o.hand.length<=5&&checked<4) {
      const other=structuredClone(s);
      const positions=other.hands.flatMap((hand,seat)=>seat===s.turn?[]:hand.map((c,i)=>c.rank===3?null:[seat,i]).filter(Boolean));
      const first=positions[0],second=positions.find(p=>p[0]!==first[0]);
      if(second) {
        const [i,x]=first,[j,y]=second;
        [other.hands[i][x],other.hands[j][y]]=[other.hands[j][y],other.hands[i][x]];
        const twin=observe(other);
        assert.deepEqual(o,twin);
        const before=JSON.stringify(o);
        const z=compare(o,m,0,1,6);
        assert.ok(z.every(Number.isFinite)&&z[7]>=2);
        assert.deepEqual(z,compare(twin,m,0,1,6));
        const rates=Array(66).fill(.5);
        assert.deepEqual(compare(o,m,0,1,6,rates),compare(twin,m,0,1,6,rates));
        assert.equal(JSON.stringify(o),before);
        for(const w of worlds(o,m,2)) {
          const sim=hypothetical(o,w);
          assert.deepEqual(observe(sim),o);
          assert.ok(finish(sim,o.seat,o.actions[0],'coop')[4]>0);
        }
        for(const k of ['hands','heartOwner','winner','seed','future','scores']) assert.throws(()=>wire({...o,[k]:0},m,'roll6'));
        checked++;
      }
    }
    record(m,o,a.ids??[]);
    s=hong3.apply(s,s.turn,a);
  }
  assert.ok(checked);
});

import {weight,bin} from '../ai/response/pass.mjs';
test('soft pass weights do not exclude legal assignments',()=>{
  const s=start([0,Array.from({length:54},(_,i)=>i)]);
  const all=s.hands.flat();
  const table=Array(66).fill(.75);
  assert.equal(weight([{s:0,hand:all}],[bin(8,6)],table),.25);
  assert.equal(weight([{s:0,hand:all}],[bin(21,6)],table),1);
  assert.throws(()=>wire(observe(s),{...memory(),declines:[-1]},'rollWeighted'));
});

test('only unseen card is public diamond three, leaving an empty shuffle bag',()=>{
  const cards=start([0,Array.from({length:54},(_,i)=>i)]).hands.flat();
  const diamond=cards.find(c=>c.suit==='D'&&c.rank===3);
  const hand=cards.filter(c=>c.id!==diamond.id).slice(0,3);
  const m=memory();
  m.played=cards.filter(c=>c!==diamond&&!hand.includes(c)).map(c=>c.id);
  const draws=worlds({seat:0,counts:[3,1,0,0,0],hand,diamond:1},m,4);
  assert.equal(draws.length,4);
  for(const w of draws)assert.deepEqual(w,[{s:1,hand:[diamond]}]);
});

import {features as gateFeatures} from '../ai/budget/gate.mjs';
test('gate features omit all risk and terminal simulation inputs',()=>{
  const a=Array.from({length:42},(_,i)=>i),b=a.map(i=>i+100);
  const x=gateFeatures(a,b);
  assert.equal(x.length,43);
  a.fill(NaN,30);b.fill(NaN,30);
  assert.deepEqual(gateFeatures(a,b),x);
});

import {decide as gateChoice} from '../ai/budget/gate.mjs';
test('a solo override requires visible own dual identity and positive preference in both fits',()=>{
  const a=Array(30).fill(0);
  const model=v=>({mean:Array(43).fill(0),sd:Array(43).fill(1),arrays:[Array.from({length:43},()=>[0]),[0],[[0]],[0],[[0,0,0,0]],[0,0,0,v]]});
  const weights={lite211:model(1),lite317:model(1)};
  assert.equal(gateChoice('rollSolo',weights,a,a),'keep');
  a[3]=1;
  assert.equal(gateChoice('rollSolo',weights,a,a),'switch');
  assert.equal(gateChoice('rollSolo',{...weights,lite211:model(-1)},a,a),'keep');
});
