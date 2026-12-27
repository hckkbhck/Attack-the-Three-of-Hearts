import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {logit} from './policy.mjs';
for(const path of process.argv.slice(2)) {
  const [xs,ys]=JSON.parse(readFileSync(path+'.verify'));
  const net=JSON.parse(readFileSync(path+'.json'));
  xs.forEach(([r,a,b],i)=>assert.ok(Math.abs(logit(net,b,r)-logit(net,a,r)-ys[i])<1e-9));
  console.log(path,'OK',xs.length);
}
