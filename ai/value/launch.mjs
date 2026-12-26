import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [dir,set,tag,...specs]=process.argv.slice(2);
const start=performance.now(),parts=4;
const list=await Promise.all(Array.from({length:parts},async(_,part)=>{
  const proc=spawn(process.execPath,['--import','tsx','ai/value/run.mjs',dir,set,tag,...specs],
    {env:{...process.env,PARTS:String(parts),PART:String(part)},stdio:'inherit'});
  const [status]=await once(proc,'exit');
  assert.equal(status,0);
  return JSON.parse(readFileSync(dir+'/'+tag+'-'+part+'.stats.json'));
}));
const stats={set,tag,specs,wallSeconds:(performance.now()-start)/1000};
for(const k of ['deals','games','steps','examples']) stats[k]=list.reduce((s,v)=>s+v[k],0);
writeFileSync(dir+'/'+tag+'.stats.json',JSON.stringify(stats,null,2),{flag:'wx'});
console.log(stats);
