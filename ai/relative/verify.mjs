import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {predict} from '../budget/gate.mjs';
for(const s of [821,907]){
  const path=process.argv[2]+'/delta'+s;
  const net=JSON.parse(readFileSync(path+'.json'));
  const [x,y]=JSON.parse(readFileSync(path+'.verify'));
  x.forEach((a,i)=>predict(net,a).forEach((v,j)=>assert.ok(Math.abs(v-y[i][j])<1e-8)));
  console.log(s,net.parameters,x.length);
}
