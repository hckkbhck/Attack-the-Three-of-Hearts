import test from 'node:test';
import assert from 'node:assert/strict';
import { hong3 } from '../engine/hong3.ts';
import { isHeartThree } from '../engine/hong3/cards.ts';
import { observe,choose,resolve } from '../ai/policy.mjs';

test('hidden heart moves without changing observation, legal ids or policy', () => {
  let checked=0;
  for(let seed=0;seed<100;seed++) {
    const s=hong3.setup({players:Array(5).fill({}),options:{},seed});
    if(s.turn===s.heartOwner) continue;
    const o=observe(s);
    const i=s.hands.findIndex((_,i)=>i!==s.turn && i!==s.heartOwner && i!==s.diamond);
    const a=s.hands[s.heartOwner], b=s.hands[i], j=a.findIndex(isHeartThree);
    [a[j],b[0]]=[b[0],a[j]];
    s.heartOwner=i;
    assert.deepEqual(observe(s),o);
    assert.deepEqual(Object.keys(o).sort(),'actions counts diamond finish hand heart last opening round seat'.split(' '));
    for(const style of ['rule','attack','safe','coop','random','rush',Array(11).fill(1),Array(40).fill(1),Array(80).fill(1),Array(128).fill(1),Array(208).fill(1)])
      assert.equal(choose(o,style),choose(observe(s),style));
    for(const id of [-1,'0',null,Infinity,o.actions.length]) {
      const r=resolve(o,id);
      assert.ok(r.fallback);
      assert.equal(hong3.validate(s,s.turn,r.action),null);
    }
    assert.throws(()=>observe({...s,winner:'draw'}));
    assert.throws(()=>observe({...s,hands:s.hands.slice(1)}));
    checked++;
  }
  assert.ok(checked>50);
});

import { requestAction } from '../ai/teacher.mjs';
test('teacher protocol rejects stale turns, secrets, malformed ids and timeouts',async()=>{
  const s=hong3.setup({players:Array(5).fill({}),options:{},seed:42});
  const o=observe(s);
  const next=hong3.apply(s,s.turn,o.actions[0]);
  const history=[{seat:s.turn,round:1,action:o.actions[0],secret:s.hands}];
  let sent;
  const r=await requestAction(next,history,async json=>{sent=JSON.parse(json);return 0},()=>true);
  assert.deepEqual(sent,{...observe(next),history:[{seat:s.turn,round:1,ids:o.actions[0].ids}]});
  assert.equal(r.fallback,false);
  for(const [fn,reason] of [[()=>new Promise(()=>{}),'timeout'],[()=>-1,'invalid'],[()=>{throw Error()},'failure']]) {
    const result=await requestAction(next,history,fn,()=>true,5);
    assert.equal(result.reason,reason);
    assert.ok(result.fallback);
    assert.equal(hong3.validate(next,next.turn,result.action),null);
  }
  assert.deepEqual(await requestAction(next,history,()=>0,()=>false),{stale:true});
});

import { withCandidate } from '../ai/policy.mjs';
import { Rng } from '../engine/core/rng.ts';
import { readFileSync } from 'node:fs';
test('browser candidate matches referee, other counts remain unchanged',()=>{
  const weights=JSON.parse(readFileSync('ai/v5.json')).weights;
  const game=withCandidate(weights);
  for(const n of [3,4,5]) for(let seed=0;seed<30;seed++) {
    let state=game.setup({players:Array(n).fill({}),options:{},seed});
    while(!state.winner) {
      const seat=state.turn,v=game.view(state,seat);
      const move=game.bot(v,seat,new Rng(0));
      if(n===5) {
        const o=observe(state);
        assert.deepEqual(move,o.actions[choose(o,weights)]);
      } else assert.deepEqual(move,hong3.bot(v,seat,new Rng(0)));
      state=game.apply(state,seat,move);
    }
  }
});

test('midgame: hidden seat swaps cannot change an ordinary choice or public history',()=>{
  const v4=JSON.parse(readFileSync('ai/v4.json')).weights;
  const v5=JSON.parse(readFileSync('ai/v5.json')).weights;
  assert.deepEqual(v5.slice(0,128),v4);
  let checks=0;
  for(let seed=0;seed<40;seed++) {
    let s=hong3.setup({players:Array(5).fill({}),options:{},seed});
    while(!s.winner) {
      const o=observe(s);
      if(!o.opening && o.heart===null && s.heartOwner!==s.turn && s.turn!==s.diamond) {
        const other=s.hands.findIndex((hand,i)=>i!==s.turn && i!==s.heartOwner &&
          hand.some(c=>c.suit!=='D'||c.rank!==3));
        if(other>=0) {
          const t=structuredClone(s), a=t.hands[t.heartOwner], b=t.hands[other];
          const j=a.findIndex(isHeartThree), k=b.findIndex(c=>c.suit!=='D'||c.rank!==3);
          [a[j],b[k]]=[b[k],a[j]];
          t.heartOwner=other;
          const after=observe(t);
          assert.deepEqual(o,after);
          assert.equal(choose(o,v5),choose(after,v5));
          checks++;
        }
      }
      if(s.heartOwner===s.turn || s.diamond===s.turn) assert.equal(choose(o,v4),choose(o,v5));
      s=hong3.apply(s,s.turn,o.actions[choose(o,'rule')]);
    }
  }
  assert.ok(checks>100);
});
