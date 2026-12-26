import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {predict} from './score.mjs';
for(const file of process.argv.slice(2)) {
  const model=JSON.parse(readFileSync(file+'.json'));
  const [xs,ys]=JSON.parse(readFileSync(file+'.verify'));
  xs.forEach((x,i)=>assert.ok(Math.abs(predict(model,x)-ys[i])<1e-10));
  console.log(file,'OK',xs.length);
}
