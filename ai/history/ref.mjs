// Referee-only. The private shuffled order never enters a player process.
import {packet} from './packet.mjs';
import {createDeck,sortCards} from '../../engine/core/cards.ts';
import {singleValue,isHeartThree,isHeartFive} from '../../engine/hong3/cards.ts';
import {hong3,estimateScores} from '../../engine/hong3.ts';
import {observe,resolve,ally} from '../policy.mjs';
import {summary,update} from './model.mjs';
import {build} from 'esbuild';
import {randomInt} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve as path} from 'node:path';
import {createReadStream,createWriteStream,writeFileSync,readFileSync} from 'node:fs';
import {createGzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';

const [dir,op,set,...args]=process.argv.slice(2);
const file=name=>path(dir,name);
const sizes={trainA:2000,trainB:18000,devA:1500,devB:4000,sealed:12000,smoke:20};
const deck=createDeck();
if(op==='freeze') {
  for(const [name,n] of Object.entries(sizes)) {
    const stream=createWriteStream(file(name+'.private'),{flags:'wx',mode:0o600});
    for(let i=0;i<n;i++) {
      const ids=deck.map(c=>c.id);
      for(let k=53;k;k--) {
        const j=randomInt(k+1);
        [ids[k],ids[j]]=[ids[j],ids[k]];
      }
      if(!stream.write(JSON.stringify([randomInt(5),ids])+'\n')) await once(stream,'drain');
    }
    stream.end();
    await once(stream,'finish');
  }
  process.exit(0);
}

function start([dealer,ids]) {
  assert.equal(new Set(ids).size,54);
  const hands=Array.from({length:5},()=>[]);
  ids.forEach((id,j)=>hands[(dealer+j)%5].push(deck[id]));
  return {dealer,hands:hands.map(a=>sortCards(a,c=>singleValue(c,5))),
    turn:hands.findIndex(a=>a.some(isHeartFive)),opening:true,round:1,last:null,finish:[],
    heart:null,diamond:hands.findIndex(a=>a.some(c=>c.rank===3&&c.suit==='D')),
    heartOwner:hands.findIndex(a=>a.some(isHeartThree)),winner:null};
}
// Only evaluation may be sharded. Keep original game index and seat assignment.
const parts=Number(process.env.HISTORY_PARTS||1);
const part=Number(process.env.HISTORY_PART||0);
assert.ok(Number.isInteger(parts)&&parts>=1&&parts<=4&&sizes[set]%parts===0);
assert.ok(Number.isInteger(part)&&part>=0&&part<parts);
assert.ok(parts===1||set==='sealed'||set==='smoke');
const suffix=parts===1?'':'.part'+part;
const bundle=file('seat-'+set+suffix+'.mjs');
await build({entryPoints:['ai/history/seat.mjs'],bundle:true,platform:'node',format:'esm',outfile:bundle});
const seats=Array.from({length:5},(_,seat)=>{
  const proc=spawn(process.execPath,['--permission','--allow-fs-read='+bundle,bundle,String(seat)],
    {env:{},stdio:['pipe','pipe','inherit']});
  const replies=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  return {proc,replies};
});
const training=set.startsWith('train');
assert.ok(sizes[set]&&op==='run'&&args.length);
const input=createInterface({input:createReadStream(file(set+'.private'))});
const outputs=args.map(spec=>{
  const [mode,checkpoint]=spec.split(':');
  assert.ok(['rule','v5','static','history','feed'].includes(mode));
  assert.ok(!training||mode==='v5');
  const model=checkpoint?JSON.parse(readFileSync(file(checkpoint+'.json'))).model:[];
  if(['feed','history'].includes(mode)) assert.equal(model.length,136);
  const key=set+'-'+spec.replace(':','-')+suffix;
  const stream=createGzip({level:1});
  const job=pipeline(stream,createWriteStream(file(key+'.gz'),{flags:'wx',mode:0o600}));
  return {mode,model,key,stream,job,rows:[],clock:0};
});
const counts=Array(272).fill(0);
let n=0,index=-1;
try {
  for await(const line of input) {
    index++;
    if(Math.floor(index*parts/sizes[set])!==part) continue;
    const initial=start(JSON.parse(line));
    const focus=index%5;
    for(const out of outputs) {
      const timer=performance.now();
      let state=initial,pending=null;
      const h=summary(),steps=[];
      const m={moves:0,illegal:0,chances:0,yields:0,retained:0,closed:0,finish:0,missed:0};
      // Model is public, identical across seats. No player sees the private deal.
      if(out.model.length) seats[focus].proc.stdin.write(JSON.stringify({model:out.model})+'\n');
      while(!state.winner) {
        assert.ok(steps.length<270);
        const o=observe(state);
        const {seat,round}=o;
        const {proc,replies}=seats[seat];
        proc.stdin.write(packet(o,h,seat===focus?out.mode:'rule')+'\n');
        const reply=await replies.next();
        assert.ok(!reply.done);
        const {action,fallback}=resolve(o,Number(reply.value));
        const ids=action.ids??[];
        if(pending && pending.round!==round) {
          if(seat===pending.seat) {
            m.retained++;
            m.closed+=Number(ids.length===o.hand.length);
          }
          pending=null;
        }
        if(seat===focus) {
          m.moves++;
          m.illegal+=Number(fallback);
          if(o.actions[0].ids?.length===o.hand.length) {
            m.finish++;
            m.missed+=Number(ids.length!==o.hand.length);
          } else if(ally(o)&&o.counts[o.last.seat]>0&&o.actions.length>1) {
            m.chances++;
            if(!ids.length) {m.yields++;pending={round,seat:o.last.seat};}
          }
        }
        state=hong3.apply(state,seat,action);
        steps.push([seat,round,ids]);
        update(h,seat,round,ids,o.counts[seat],o.diamond,training?counts:null);
      }
      if(!training) {
        const role=focus===state.heartOwner?(focus===state.diamond?'solo':'heart'):
          focus===state.diamond?'diamond':state.heartOwner===state.diamond?'vsSolo':'ordinary';
        out.rows.push({seat:focus,role,score:estimateScores(state)[focus],...m});
      }
      if(!out.stream.write(JSON.stringify(steps)+'\n')) await once(out.stream,'drain');
      out.clock+=performance.now()-timer;
    }
    n++;
    if(n%1000===0) console.log(set,n);
  }
  assert.equal(n,sizes[set]/parts);
  for(const out of outputs) {
    out.stream.end();
    await out.job;
    writeFileSync(file(out.key+'.json'),JSON.stringify({games:n,seconds:out.clock/1000,
      ...(training?{counts}:{rows:out.rows})}),{flag:'wx'});
  }
} finally {
  for(const {proc} of seats) proc.stdin.end();
}
