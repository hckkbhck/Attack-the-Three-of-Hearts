import {createInterface} from 'node:readline';
import {act} from './score.mjs';
if(!process.permission || process.permission.has('fs.read','/') ||
    process.permission.has('fs.write') || process.permission.has('child') ||
    process.permission.has('worker')) throw Error('restricted seat required');
const seat=Number(process.argv[2]);
let models={};
for await(const line of createInterface({input:process.stdin})) {
  const batch=JSON.parse(line);
  if(batch.models) {models=batch.models;continue;}
  const moves=batch.map(({o,m,mode})=>{
    if(o.seat!==seat||o.hand.length!==o.counts[seat]) throw Error('seat mismatch');
    const t=performance.now();
    const move=act(o,m,mode,models[mode]);
    move.us=(performance.now()-t)*1000;
    return move;
  });
  process.stdout.write(JSON.stringify(moves)+'\n');
}
