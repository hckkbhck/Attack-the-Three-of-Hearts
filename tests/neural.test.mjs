import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../ai/value/deal.mjs';
import {observe} from '../ai/policy.mjs';
import {wire} from '../ai/value/wire.mjs';
import {memory} from '../ai/value/score.mjs';
import {worlds} from '../ai/neural/belief.mjs';
import {role} from '../ai/neural/policy.mjs';
import {isHeartThree} from '../engine/hong3/cards.ts';

test('hidden heart reassignment cannot alter observations, roles, samples or wire bytes',()=>{
  const state=start([0,Array.from({length:54},(_,i)=>i)]);
  state.turn=state.diamond;
  const other=structuredClone(state);
  const j=other.hands[other.heartOwner].findIndex(isHeartThree);
  const target=[0,1,2,3,4].find(i=>i!==state.turn&&i!==state.heartOwner);
  assert.notEqual(state.turn,state.heartOwner);
  const a=other.hands[other.heartOwner],b=other.hands[target];
  [a[j],b[0]]=[b[0],a[j]];
  other.heartOwner=target;
  const x=observe(state),y=observe(other),m=memory();
  assert.equal(role(x),1);
  assert.deepEqual(wire(x,m,'collect8'),wire(y,m,'collect8'));
  assert.deepEqual(worlds(x,m),worlds(y,m));
  for(const k of ['seed','winner','hands','heartOwner','nextMove','pool','score'])
    assert.throws(()=>wire({...x,[k]:1},m,'collect8'));
});
test('simulated worlds conserve all unseen cards and locate the public diamond',()=>{
  const s=start([0,Array.from({length:54},(_,i)=>i)]);
  s.turn=(s.diamond+1)%5;
  const o=observe(s);
  for(const w of worlds(o,memory())) {
    for(const {s:seat,hand} of w) {
      assert.equal(hand.length,o.counts[seat]);
      assert.equal(hand.some(c=>c.suit==='D'&&c.rank===3),seat===o.diamond);
    }
    assert.equal(new Set([...o.hand,...w.flatMap(a=>a.hand)].map(c=>c.id)).size,54);
  }
});
