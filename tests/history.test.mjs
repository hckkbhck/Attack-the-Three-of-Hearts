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
