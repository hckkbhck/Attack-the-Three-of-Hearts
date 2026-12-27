import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../ai/value/deal.mjs';
import {memory,record} from '../ai/value/score.mjs';
import {observe,choose} from '../ai/policy.mjs';
import {hong3} from '../engine/hong3.ts';
import {group} from '../ai/listwise/play.mjs';

test('rank groups are legal, distinct and invariant under concealed exchanges',()=>{
  let s=start([2,Array.from({length:54},(_,i)=>i*17%54)]);
  const m=memory();
  let n=0;
  while(!s.winner){
    const o=observe(s),i=choose(o,'rule'),g=group(o,m,i);
    if(g.length){
      assert.ok([3,4].includes(g.length));
      assert.equal(g[0].i,i);
      assert.ok(g.every(a=>o.actions[a.i]&&a.v.length===43&&a.v.every(Number.isFinite)));
      assert.equal(new Set(g.map(a=>a.v.join(','))).size,g.length);
      const twin=structuredClone(s);
      const pos=twin.hands.flatMap((h,j)=>j===s.turn?[]:h.flatMap((c,k)=>c.rank===3?[]:[[j,k]]));
      const p=pos[0],q=pos.find(t=>t[0]!==p[0]);
      if(q){
        const [a,b]=p,[c,d]=q;
        [twin.hands[a][b],twin.hands[c][d]]=[twin.hands[c][d],twin.hands[a][b]];
        assert.deepEqual(group(observe(twin),m,i),g);n++;
      }
    }
    record(m,o,o.actions[i].ids??[]);
    s=hong3.apply(s,s.turn,o.actions[i]);
  }
  assert.ok(n);
});

import {relative} from '../ai/relative/play.mjs';
test('relative policy requires two votes and never breaks a group',()=>{
  const net=win=>({mean:Array(56).fill(0),sd:Array(56).fill(1),arrays:[Array.from({length:56},()=>[0]),[0],[[0]],[0],[[0,0,0,0,0]],[0,win,0,0,0]]});
  const items=[{i:1,v:Array(43).fill(0)},{i:0,v:Array(43).fill(0)}];
  const models={delta821:net(.2),delta907:net(.2)};
  assert.equal(relative(items,'rollDeltaWin',models),0);
  assert.equal(relative(items,'rollDeltaTeam',models),null);
  assert.equal(relative(items,'rollDeltaWin',{...models,delta821:net(0)}),null);
  items[1].v[32]=1;
  assert.equal(relative(items,'rollDeltaWin',models),null);
});
