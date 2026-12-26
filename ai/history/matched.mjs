// Each shard owns a dedicated referee and five seat processes.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [dir,set,...specs]=process.argv.slice(2);
assert.ok(set==='smoke'||set==='sealed');
const parts=4,start=performance.now();
await Promise.all(Array.from({length:parts},async(_,part)=>{
  const proc=spawn(process.execPath,['--import','tsx','ai/history/ref.mjs',dir,'run',set,...specs],
    {env:{...process.env,HISTORY_PARTS:String(parts),HISTORY_PART:String(part)},stdio:'inherit'});
  const [status]=await once(proc,'exit');
  assert.equal(status,0);
}));
for(const spec of specs) {
  const key=dir+'/'+set+'-'+spec.replace(':','-');
  const rows=[];
  let seconds=0;
  for(let part=0;part<parts;part++) {
    const file=key+'.part'+part;
    const data=JSON.parse(readFileSync(file+'.json'));
    rows.push(...data.rows);
    seconds+=data.seconds;
    appendFileSync(key+'.gz',readFileSync(file+'.gz'),{flag:part?'a':'wx',mode:0o600});
  }
  assert.ok(rows.every((r,i)=>r.seat===i%5));
  writeFileSync(key+'.json',JSON.stringify({games:rows.length,seconds,rows}),{flag:'wx'});
}
console.log('elapsed seconds',(performance.now()-start)/1000);
