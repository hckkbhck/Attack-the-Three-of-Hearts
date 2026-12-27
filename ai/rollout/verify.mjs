import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {utility} from './network.mjs';
for(const key of ['policy91','policy137','value91','value137']){
  const large=process.argv.includes('--large');
  const name=(process.argv.includes('--early')?(large?'big':'small'):(large?'wide':''))+key;
  const p=process.argv[2]+'/'+name;
  const net=JSON.parse(readFileSync(p+'.json'));
  const [xs,rs,ts]=JSON.parse(readFileSync(p+'.verify'));
  xs.forEach(([a,b],i)=>assert.ok(Math.abs(utility(net,b,rs[i])-utility(net,a,rs[i])-ts[i])<1e-8));
  console.log(name,net.parameters,xs.length);
}
