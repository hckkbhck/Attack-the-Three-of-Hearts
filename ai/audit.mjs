// Offline audit. No strategy imports or calls to the production scorer.
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { createDeck,cardLabel } from '../engine/core/cards.ts';

const deck=createDeck();
const id=label=>deck.find(c=>cardLabel(c)===label).id;
const heart=id('♥3'),diamond=id('♦3'),opening=id('♥5');

function inspect(record) {
  const {initial,dealer,steps,scores,finish,winner}=record;
  const owner=new Int8Array(54).fill(-1);
  const left=initial.map((hand,i)=>{
    assert.equal(hand.length,i===(dealer+4)%5?10:11);
    for(const c of hand) {
      assert.equal(owner[c],-1);
      owner[c]=i;
    }
    return hand.length;
  });
  const h=owner[heart],d=owner[diamond];
  const red=i=>i===h || i===d;
  const rank=[];
  let turn=owner[opening],round=1,last=-1,end=null;
  function next(seat) {
    for(let j=1;j<=5;j++) if(left[(seat+j)%5]) return (seat+j)%5;
    throw Error('empty table');
  }
  for(let k=0;k<steps.length;k++) {
    const step=steps[k];
    const [seat,r,index,ids]=Array.isArray(step)?step:[step.seat,step.round,step.index,step.action.ids??[]];
    assert.ok(!step.fallback && Number.isInteger(index) && index>=0);
    assert.equal(end,null);
    assert.equal(turn,seat);
    assert.equal(round,r);
    if(k===0) assert.ok(ids.includes(opening));
    if(!ids.length) {
      assert.notEqual(last,-1);
      turn=next(seat);
      if(turn===(left[last]?last:next(last))) {
        last=-1;
        round++;
      }
      continue;
    }
    for(const c of ids) {
      assert.equal(owner[c],seat);
      owner[c]=-1;
      left[seat]--;
    }
    last=seat;
    if(!left[seat]) {
      rank.push(seat);
      const remaining=left.map((n,i)=>n>0?red(i):null).filter(x=>x!==null);
      if(remaining.every(b=>b===remaining[0])) {
        end=remaining[0]===red(rank[0])?'draw':remaining[0]?'other':'red';
      }
    }
    turn=next(seat);
  }
  assert.ok(end);
  assert.deepEqual(rank,finish);
  assert.equal(end,winner);
  const base=left.filter(n=>n>0).length+Number(left[h]>0);
  const expected=left.map((_,i)=>{
    if(end==='draw') return 0;
    if(h===d) return (end==='red'?2:-1)*(i===h?4:-1);
    return (red(i)===(end==='red')?1:-1)*base*(i===h?2:1);
  });
  assert.deepEqual(expected,scores);
  assert.equal(scores.reduce((s,n)=>s+n),0);
  return h===d;
}
const seen=new Set();
for(const dir of process.argv.slice(2)) {
  const seeds=new Set();
  const stats={dir,games:0,steps:0,red:0,other:0,draw:0,solo:0};
  const input=createReadStream(dir+'/judge.jsonl.gz').pipe(createGunzip());
  for await(const line of createInterface({input})) {
    const row=JSON.parse(line);
    assert.ok(!seen.has(row.seed));
    seeds.add(row.seed);
    stats.solo+=Number(inspect(row));
    stats.games++;
    stats.steps+=row.steps.length;
    stats[row.winner]++;
  }
  for(const seed of seeds) seen.add(seed);
  console.log(JSON.stringify({...stats,distinctSeeds:seeds.size}));
}
