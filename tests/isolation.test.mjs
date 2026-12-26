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
    for(const style of ['rule','attack','safe','coop','random','rush',Array(11).fill(1)])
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
