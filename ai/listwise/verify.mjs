import {predict} from '../budget/gate.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const seed of [401,619]){
  const name=(process.argv.includes('--large')?'large':'compact')+seed;
  const file=process.argv[2]+'/'+name;
  const net=JSON.parse(readFileSync(file+'.json'));
  const [x,y]=JSON.parse(readFileSync(file+'.verify'));
  x.forEach((group,i)=>group.forEach((a,j)=>predict(net,a).forEach((v,k)=>assert.ok(Math.abs(v-y[i][j][k])<1e-8))));
  console.log(name,net.parameters,x.length*4);
}
