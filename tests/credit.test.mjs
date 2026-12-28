import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../ai/value/deal.mjs';
import {memory,record} from '../ai/value/score.mjs';
import {observe,choose} from '../ai/policy.mjs';
import {hong3} from '../engine/hong3.ts';
import {choices} from '../ai/credit/play.mjs';
test('public teammate choice uses only public history and own hand',()=>{
  let s=start([2,Array.from({length:54},(_,i)=>i*17%54)]);
  const m=memory();let checked=0;
  while(!s.winner){
    const o=observe(s),i=choose(o,'rule'),opt=choices(o,m,i)[0];
    assert.deepEqual(choices({...o,heart:null},m,i),[]);
    assert.deepEqual(choices({...o,heart:o.diamond},m,i),[]);
    if(opt){
      assert.notEqual(o.heart,null);
      assert.notEqual(i,opt.i);
      assert.ok(opt.x.slice(1).every(a=>a.length===60&&a.every(Number.isFinite)));
      const t=structuredClone(s);
      const pos=t.hands.flatMap((h,j)=>j===s.turn?[]:h.flatMap((c,k)=>c.rank===3?[]:[[j,k]]));
      const p=pos[0],q=pos.find(v=>v[0]!==p[0]);
      if(q){
        const [a,b]=p,[c,d]=q;
        [t.hands[a][b],t.hands[c][d]]=[t.hands[c][d],t.hands[a][b]];
        assert.deepEqual(choices(observe(t),m,i)[0],opt);
        checked++;
      }
    }
    record(m,o,o.actions[i].ids??[]);
    s=hong3.apply(s,s.turn,o.actions[i]);
  }
  assert.ok(checked>0);
});
