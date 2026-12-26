// Only aggregate public event counters are used. No referee import.
import {readFileSync,writeFileSync} from 'node:fs';
import {fit} from './model.mjs';
const [dir,name,...batches]=process.argv.slice(2);
const counts=Array(272).fill(0);
let games=0;
for(const b of batches) {
  const d=JSON.parse(readFileSync(dir+'/'+b+'-v5.json'));
  d.counts.forEach((n,i)=>counts[i]+=n);
  games+=d.games;
}
const t=performance.now();
const model=fit(counts);
const ms=performance.now()-t;
const events=counts.reduce((s,n,i)=>s+(i%2?0:n),0);
console.log({games,events,ms});
writeFileSync(dir+'/'+name+'.json',JSON.stringify({games,events,ms,model},null,2),{flag:'wx'});
