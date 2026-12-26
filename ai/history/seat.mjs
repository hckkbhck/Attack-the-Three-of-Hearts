import {createInterface} from 'node:readline';
import {decide} from './model.mjs';
// One restricted process per seat. No paths, shuffle state, or referee IPC handles.
if(!process.permission || process.permission.has('fs.read','/') ||
    process.permission.has('fs.write') || process.permission.has('child') ||
    process.permission.has('worker')) throw Error('expected restricted seat process');
const seat=Number(process.argv[2]);
let model=[];
for await(const line of createInterface({input:process.stdin})) {
  const packet=JSON.parse(line);
  if(packet.model) {model=packet.model;continue;}
  const {o,h,mode}=packet;
  if(o.seat!==seat || o.hand.length!==o.counts[seat] || !o.actions.length) throw Error('seat mismatch');
  process.stdout.write(decide(o,h,mode,model)+'\n');
}
