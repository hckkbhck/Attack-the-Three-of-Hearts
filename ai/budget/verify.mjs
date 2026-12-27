import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {predict} from './gate.mjs';
for(const prefix of ['lite','max'])for(const seed of [211,317]){
  const f=process.argv[2]+'/'+prefix+seed;
  const net=JSON.parse(readFileSync(f+'.json'));
  const [x,y]=JSON.parse(readFileSync(f+'.verify'));
  x.forEach((a,i)=>predict(net,a).forEach((v,k)=>assert.ok(Math.abs(v-y[i][k])<1e-8)));
  console.log(prefix,seed,net.parameters,x.length);
}
