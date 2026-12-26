// Private referee only. No seed files or external deal sources.
import {randomInt} from 'node:crypto';
import {createWriteStream} from 'node:fs';
import {once} from 'node:events';
import {createDeck,sortCards} from '../../engine/core/cards.ts';
import {singleValue,isHeartThree,isHeartFive} from '../../engine/hong3/cards.ts';
import assert from 'node:assert/strict';

export const sizes={smoke:40,pilot:4000,dev1:1500,scale:46000,dev2:4000,final:12000,extend:54000,replicate:8000};
const deck=createDeck();
export function start([dealer,ids]) {
  assert.ok(ids.length===54 && new Set(ids).size===54);
  const hands=Array.from({length:5},()=>[]);
  ids.forEach((id,j)=>hands[(dealer+j)%5].push(deck[id]));
  return {dealer,hands:hands.map(a=>sortCards(a,c=>singleValue(c,5))),
    turn:hands.findIndex(a=>a.some(isHeartFive)),opening:true,round:1,last:null,finish:[],
    heart:null,diamond:hands.findIndex(a=>a.some(c=>c.rank===3&&c.suit==='D')),
    heartOwner:hands.findIndex(a=>a.some(isHeartThree)),winner:null};
}
export async function freeze(dir,extra=false,splits=sizes) {
  const seen=new Set();
  for(const [name,n] of Object.entries(splits)) {
    if(extra!==['extend','replicate'].includes(name)) continue;
    const stream=createWriteStream(dir+'/'+name+'.private',{flags:'wx',mode:0o600});
    for(let i=0;i<n;i++) {
      const ids=deck.map(c=>c.id);
      for(let k=53;k;k--) {
        const j=randomInt(k+1);
        [ids[k],ids[j]]=[ids[j],ids[k]];
      }
      const row=JSON.stringify([randomInt(5),ids]);
      assert.ok(!seen.has(row));
      seen.add(row);
      if(!stream.write(row+'\n')) await once(stream,'drain');
    }
    stream.end();
    await once(stream,'finish');
  }
  console.log('frozen unique deals',seen.size);
}
