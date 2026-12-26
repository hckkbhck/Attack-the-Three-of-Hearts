// Read public actions only. Card ownership is checked by the live referee.
import assert from 'node:assert/strict';
import {createReadStream,readFileSync} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {createDeck} from '../../engine/core/cards.ts';
import {pattern,beats,isHeartFive} from '../../engine/hong3/cards.ts';
const [dir,...names]=process.argv.slice(2);
const deck=createDeck();
let total=0,actions=0;
for(const key of names) {
  let n=0,steps=0;
  const stream=createReadStream(dir+'/'+key+'.gz').pipe(createGunzip());
  for await(const line of createInterface({input:stream})) {
    const moves=JSON.parse(line);
    const seen=new Set();
    let last=null,round=1;
    assert.ok(moves.length>0 && moves.length<=270);
    for(const [seat,r,ids] of moves) {
      assert.ok(Number.isInteger(seat)&&seat>=0&&seat<5);
      if(r!==round) {
        assert.equal(r,round+1);
        assert.ok(last);
        round=r;
        last=null;
      }
      if(!ids.length) { assert.ok(last); continue; }
      const cards=ids.map(id=>deck[id]);
      if(!seen.size) assert.ok(cards.some(isHeartFive));
      for(const card of cards) {
        assert.ok(card&&!seen.has(card.id));
        seen.add(card.id);
      }
      const p=pattern(cards,5);
      assert.ok(p&&(!last||beats(p,last)));
      last=p;
    }
    n++;
    steps+=moves.length;
  }
  assert.equal(n,JSON.parse(readFileSync(dir+'/'+key+'.json')).games);
  total+=n;
  actions+=steps;
  console.log(key,n,steps);
}
console.log('total',total,actions);
