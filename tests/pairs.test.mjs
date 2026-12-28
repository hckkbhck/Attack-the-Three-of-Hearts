import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../ai/value/deal.mjs';
import {memory,record} from '../ai/value/score.mjs';
import {observe,choose} from '../ai/policy.mjs';
import {hong3} from '../engine/hong3.ts';
import {alternative} from '../ai/pairs/play.mjs';
test('pure pair choice uses only public history and own hand',()=>{
  let s=start([2,Array.from({length:54},(_,i)=>i*17%54)]);
  const m=memory();let checked=0;
  while(!s.winner){
    const o=observe(s),i=choose(o,'rule'),opt=alternative(o,m,i);
    if(opt){
      assert.equal(opt.x[1][30],1);assert.notEqual(opt.x[1][32],opt.x[2][32]);
      assert.notEqual(i,opt.i);
      assert.ok(opt.x.slice(1).every(a=>a.length===60&&a.every(Number.isFinite)));
      const t=structuredClone(s);
      const pos=t.hands.flatMap((h,j)=>j===s.turn?[]:h.flatMap((c,k)=>c.rank===3?[]:[[j,k]]));
      const p=pos[0],q=pos.find(v=>v[0]!==p[0]);
      if(q){
        const [a,b]=p,[c,d]=q;
        [t.hands[a][b],t.hands[c][d]]=[t.hands[c][d],t.hands[a][b]];
        assert.deepEqual(alternative(observe(t),m,i),opt);
        checked++;
      }
    }
    record(m,o,o.actions[i].ids??[]);
    s=hong3.apply(s,s.turn,o.actions[i]);
  }
  assert.ok(checked>0);
});

import {prefer} from '../ai/pairs/play.mjs';
test('extreme score support, reversed order and exit veto',()=>{
  const t=Array(49).fill(0);
  t[36]=30;t[39]=10;
  assert.ok(prefer(t,1,'rollKeepRisk',true));
  assert.ok(!prefer(t,-1,'rollKeepMean',false));
  t[42]=12;
  assert.ok(!prefer(t,1,'rollKeepRisk',true));
  t[0]=60;
  assert.ok(prefer(t,-1,'rollKeepMean',false));
  assert.throws(()=>prefer([],1,'rollKeepMean',false));
});
