import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {predict} from '../budget/gate.mjs';
for(const prefix of ['control','deepControl'])for(const s of [67,173]){
  const path=process.argv[2]+'/'+prefix+s;
  const net=JSON.parse(readFileSync(path+'.json'));
  const [x,y]=JSON.parse(readFileSync(path+'.verify'));
  x.forEach((a,i)=>predict(net,a).forEach((v,j)=>assert.ok(Math.abs(v-y[i][j])<1e-8)));
  console.log(prefix,s,net.parameters,x.length);
}
