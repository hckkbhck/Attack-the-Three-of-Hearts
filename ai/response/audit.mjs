// Offline referee only. Reconstruct ownership and legal actions, never export hands.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {start} from '../value/deal.mjs';
import {observe} from '../policy.mjs';
import {hong3,estimateScores} from '../../engine/hong3.ts';
const [d,...tags]=process.argv.slice(2);
for(const tag of tags){
  const root=d+'/'+tag;
  const deals=readFileSync(root+'.private','utf8').trim().split('\n').map(x=>JSON.parse(x));
  const meta=JSON.parse(readFileSync(root+'.stats.json'));
  let games=0,steps=0,missed=0;
  for(let p=0;p<4;p++){
    const file=root+'-'+p;
    const rows=meta.examples?null:new Map(JSON.parse(readFileSync(file+'.rows')).map(r=>[r.index+' '+r.spec,r.scores]));
    for(const line of gunzipSync(readFileSync(file+'.gz')).toString().trim().split('\n')){
      const [i,spec,log]=JSON.parse(line);
      let state=start(deals[i]);
      for(const [seat,round,ids] of log){
        assert.equal(seat,state.turn);
        assert.equal(round,state.round);
        const o=observe(state);
        const move=o.actions.find(a=>(a.ids??[]).length===ids.length&&ids.every((v,j)=>a.ids[j]===v));
        assert.ok(move);
        if(o.actions.some(a=>a.ids?.length===o.hand.length)&&ids.length!==o.hand.length)missed++;
        state=hong3.apply(state,seat,move);
        steps++;
      }
      assert.ok(state.winner);
      if(rows)assert.deepEqual(estimateScores(state),rows.get(i+' '+spec));
      games++;
    }
  }
  assert.equal(games,meta.games);
  assert.equal(steps,meta.steps);
  console.log(tag,{games,steps,missed});
}
