import test from 'node:test';
import assert from 'node:assert/strict';
import {roster,track} from '../ai/squad/protocol.mjs';

test('squad: one ordinary substitution and exact side swaps',()=>{
  for(let d=0;d<5;d++) for(let h=0;h<5;h++) {
    const state={diamond:d,heartOwner:h};
    const a=roster(state,h,'E/D'),b=roster(state,h,'D/E');
    assert.equal(a.styles.filter(x=>x==='E').length,d===h?4:3);
    assert.ok(a.styles.every((s,i)=>s!==b.styles[i]));
    const one=roster(state,h,'one/D');
    assert.equal(one.styles.filter(x=>x==='E').length,1);
    assert.ok(!one.red[one.seat]);
  }
});
test('squad: multiple passes credit one completed handoff only',()=>{
  const g=roster({diamond:3,heartOwner:3},0,'E/D');
  const o={heart:3,diamond:3,counts:[2,2,2,1,1],last:{seat:0},actions:[{ids:[1]},{}],hand:[{},{}],round:1};
  for(const seat of [1,2]) track(g,{...o,seat},[],2);
  track(g,{...o,seat:0,round:2,last:null},[1,2],3);
  assert.equal(g.metrics.reduce((n,m)=>n+m.closed,0),1);
  assert.equal(g.metrics[1].held,1);
});
