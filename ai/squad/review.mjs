// Offline review from frozen demo decks, never from training or sealed sets.
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {mkdtempSync,copyFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const [source,ordinary='E',red='D',id='0']=process.argv.slice(2);
const valid=['rule','v5','B','C','D','E','deep','F','G','F2','G2','H'];
assert.ok(source&&valid.includes(ordinary)&&valid.includes(red)&&/^[0-3]$/.test(id),
  'review.mjs DATA_DIR ORDINARY RED 0..3');
const dir=mkdtempSync(resolve(source,'review-'));
for(const name of new Set(['C','wave2-wide','guard2-team','guard2-deep',ordinary,red])) {
  const file=name+'.json';
  if(existsSync(join(source,file))) copyFileSync(join(source,file),join(dir,file));
}
copyFileSync(join(source,'demo6.private'),join(dir,'demo6.private'));
const spec=ordinary+'/'+red;
console.log(dir,spec,id);
for(const args of [['ai/value/launch.mjs',dir,'demo6','show',spec],
  ['--import','tsx','ai/squad/replay.mjs',dir,'show',id,spec]]) {
  const result=spawnSync(process.execPath,args,{stdio:'inherit'});
  if(result.status!==0) process.exit(1);
}
