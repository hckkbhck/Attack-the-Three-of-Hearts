// Referee-only, post-game. Never imported by the seat bundle.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {start} from '../value/deal.mjs';
import {hong3,estimateScores} from '../../engine/hong3.ts';
import {observe,resolve} from '../policy.mjs';
import {createDeck,cardLabel} from '../../engine/core/cards.ts';

const [dir,tag,number,spec]=process.argv.slice(2);
const index=Number(number);
const stats=JSON.parse(readFileSync(dir+'/'+tag+'.stats.json'));
assert.ok(Number.isInteger(index)&&index>=0&&index<stats.deals&&(stats.specs.includes(spec)||stats.examples>0&&/^branch[123]?$/.test(spec)));
const prefix=dir+'/'+tag+'-'+Math.floor(index*4/stats.deals);
const lines=gunzipSync(readFileSync(prefix+'.gz')).toString().trim().split('\n');
const [, ,log]=lines.map(s=>JSON.parse(s)).find(([i,s])=>i===index&&s===spec);
const deck=createDeck();
let state=start(JSON.parse(readFileSync(dir+'/'+stats.set+'.private','utf8').split('\n')[index]));
for(const [seat,round,ids] of log) {
  assert.equal(state.turn,seat);
  assert.equal(state.round,round);
  assert.ok(!state.winner);
  const o=observe(state);
  const k=o.actions.findIndex(a=>JSON.stringify(a.ids??[])===JSON.stringify(ids));
  assert.ok(k>=0);
  const {action,fallback}=resolve(o,k);
  assert.ok(!fallback);
  console.log(round,seat,ids.map(i=>cardLabel(deck[i])).join(' ')||'过');
  state=hong3.apply(state,seat,action);
}
assert.ok(state.winner);
const scores=estimateScores(state);
if(spec!=='explore'&&!spec.startsWith('branch')){
  const row=JSON.parse(readFileSync(prefix+'.rows')).find(r=>r.index===index&&r.spec===spec);
  assert.deepEqual(scores,row.scores);
}
assert.equal(Object.values(scores).reduce((a,b)=>a+b,0),0);
console.log(state.winner,scores);
