// Offline public-log check, not used by training or policy selection.
import {createReadStream,readFileSync} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {createDeck} from '../../engine/core/cards.ts';
import {pattern,beats,isHeartFive} from '../../engine/hong3/cards.ts';

const deck=createDeck();
const [dir,...tags]=process.argv.slice(2);
for(const tag of tags) {
  const summary=JSON.parse(readFileSync(dir+'/'+tag+'.stats.json'));
  const focal=[];
  if(['learn6','scale6','redPilot','redMore','fit8','more8','fit9','more9','fit12','fit15','fit19','more19','pilot46','fit46','cal46','pilot42','fit42','cal42','pilot38','fit38','cal38','rare34','fit34','late34','cal34','fit31','late31','cal31','fit28','late28','cal28','fit25','late25','cal25'].includes(summary.set)) {
    const {start}=await import('./deal.mjs');
    const {focal:pick}=await import('../red/protocol.mjs');
    const {table}=await import('../neural/protocol.mjs');
    const {roster}=await import('../squad/protocol.mjs');
    const input=createReadStream(dir+'/'+summary.set+'.private');
    for await(const line of createInterface({input})) {
      focal.push(/(?:[89]|12|15|19|25|28|31|34|38|42|46)$/.test(summary.set)?table(start(JSON.parse(line)),focal.length,'explore',true,summary.set==='fit12'||summary.set==='fit15'||summary.set.endsWith('19')||summary.set.match(/25$|28$|31$|34$|38$|42$|46$/)).seat:summary.set.startsWith('red')?pick(start(JSON.parse(line)),focal.length):roster(start(JSON.parse(line)),focal.length,'one/D').seat);
    }
    assert.equal(focal.length,summary.deals);
  }
  const baselines=new Map();
  let games=0,steps=0,pairs=0;
  const indexes=new Map();
  for(let part=0;part<4;part++) {
    const input=createReadStream(dir+'/'+tag+'-'+part+'.gz').pipe(createGunzip());
    const branches=[];
    for await(const line of createInterface({input})) {
      const [index,mode,log]=JSON.parse(line);
      const seen=new Set();
      let last=null,r=1;
      for(const [seat,round,ids] of log) {
        assert.ok(Number.isInteger(seat)&&seat>=0&&seat<5);
        if(round!==r) {
          assert.equal(round,r+1);
          assert.ok(last);
          r=round;
          last=null;
        }
        if(!ids.length) {assert.ok(last);continue;}
        const cards=ids.map(i=>deck[i]);
        if(!seen.size) assert.ok(cards.some(isHeartFive));
        for(const id of ids) {
          assert.ok(deck[id]&&!seen.has(id));
          seen.add(id);
        }
        const p=pattern(cards,5);
        assert.ok(p&&(!last||beats(p,last)));
        last=p;
      }
      if(mode.startsWith('branch')) branches.push([index,log]);
      else {
        if(mode==='explore') baselines.set(index,log);
        if(!indexes.has(index)) indexes.set(index,new Set());
        assert.ok(!indexes.get(index).has(mode));
        indexes.get(index).add(mode);
      }
      games++;
      steps+=log.length;
      // Training groups are emitted before their forks in each batch of 96.
      if(branches.length && mode==='explore' && index%96===0) verify();
    }
    verify();
    function verify() {
      for(const [index,log] of branches) {
        const base=baselines.get(index);
        const j=log.findIndex((step,i)=>JSON.stringify(step)!==JSON.stringify(base[i]));
        assert.ok(j>=0 && base[j] && base[j][0]===(focal[index]??index%5) && log[j][0]===base[j][0]);
        assert.equal(base[j][1],log[j][1]);
        pairs++;
      }
      branches.length=0;
    }
    baselines.clear();
  }
  assert.equal(games,summary.games);
  assert.equal(steps,summary.steps);
  assert.equal(pairs,summary.examples);
  assert.equal(indexes.size,summary.deals);
  assert.ok([...indexes.values()].every(s=>summary.specs.every(m=>s.has(m))));
  console.log(tag,indexes.size,games,steps,pairs);
}
