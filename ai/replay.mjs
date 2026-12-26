import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {createGunzip} from 'node:zlib';
import assert from 'node:assert/strict';
import {game} from './referee.mjs';

const [dir,id]=process.argv.slice(2);
let lineNo=0;
for await(const line of createInterface({input:createReadStream(dir+'/judge.jsonl.gz').pipe(createGunzip())})) {
  if(++lineNo!==Number(id)) continue;
  const row=JSON.parse(line);
  const log=game(row.seed,[],null,row.steps.map(s=>({index:s[2]})));
  const {seed,dealer,initial,steps,scores,winner,finish}=log;
  assert.ok(steps.every(s=>!s.fallback));
  assert.deepEqual({...row,seed,dealer,initial,scores,winner,finish,
    steps:steps.map(s=>[s.seat,s.round,s.index,s.action.ids??[]])},row);
  console.log(JSON.stringify(log,null,2));
  break;
}
assert.ok(Number(id)>0 && lineNo===Number(id),'game not found');
