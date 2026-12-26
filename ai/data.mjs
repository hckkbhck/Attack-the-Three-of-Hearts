import { mkdirSync,createReadStream,createWriteStream,writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip,createGzip } from 'node:zlib';
import { once } from 'node:events';
import { pipeline } from 'node:stream/promises';
import assert from 'node:assert/strict';
import { game } from './referee.mjs';
import { Rng } from '../engine/core/rng.ts';

const [dir,mode,arg] = process.argv.slice(2);
const path = name => dir+'/'+name+'.jsonl.gz';
if (mode==='replay') {
  let id=0;
  for await (const line of createInterface({input:createReadStream(path('judge')).pipe(createGunzip())})) {
    if (++id!==Number(arg)) continue;
    const record=JSON.parse(line);
    const result=game(record.seed,record.styles,null,record.steps);
    assert.deepEqual(result,record);
    console.log(JSON.stringify(result,null,2));
    break;
  }
  assert.ok(Number(arg)>0 && id===Number(arg),'game not found');
} else {
  assert.equal(mode,'generate');
  mkdirSync(dir,{recursive:true});
  const n=Number(arg || 10000);
  assert.ok(n>0 && n<=10000 && n%10===0);
  const jobs=[];
  function writer(name) {
    const gzip=createGzip({level:2});
    streams.push(gzip);
    jobs.push(pipeline(gzip,createWriteStream(path(name),{flags:'wx'})));
    return async data=>{
      if (!gzip.write(JSON.stringify(data)+'\n')) await once(gzip,'drain');
    };
  }
  const streams=[];
  // Keep one compressed line per game. IDs are line numbers, never inputs.
  const output=['judge','train','valid','test'].map(writer);
  const totals={games:n,steps:0,red:0,other:0,draw:0,solo:0};
  const pool=['rule','rule','rule','safe','attack','rush','coop','coop','random'];
  for(let i=0;i<n;i++) {
    const rng=new Rng(2000000+i);
    const styles=Array.from({length:5},()=>rng.pick(pool));
    const examples=[];
    const result=game(100000+i,styles,(o,index,fallback)=>{
      assert.ok(!fallback);
      examples.push([o,index]);
    });
    assert.equal(result.scores.reduce((a,b)=>a+b),0);
    totals.steps+=examples.length;
    totals[result.winner]++;
    totals.solo+=Number(result.heartOwner===result.diamond);
    await output[0](result);
    await output[i<n*.8?1:i<n*.9?2:3](examples);
    if(i===0) writeFileSync(dir+'/sample.json',JSON.stringify(result,null,2));
  }
  streams.forEach(s=>s.end());
  await Promise.all(jobs);
  writeFileSync(dir+'/counts.json',JSON.stringify(totals,null,2));
  console.log(totals);
}
