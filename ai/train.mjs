import { createReadStream,writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { features,dot } from './policy.mjs';
const dir=process.argv[2];
const w=Array(11).fill(0);
async function epoch(split) {
  const start=performance.now();
  let games=0,n=0,correct=0,loss=0;
  const input=createReadStream(dir+'/'+split+'.jsonl.gz').pipe(createGunzip());
  for await(const line of createInterface({input})) {
    games++;
    for(const [o,y] of JSON.parse(line)) {
      if(o.actions.length<2) continue;
      const xs=o.actions.map(a=>features(o,a));
      const scores=xs.map(x=>dot(w,x));
      const max=Math.max(...scores);
      const exp=scores.map(s=>Math.exp(s-max));
      const sum=exp.reduce((a,b)=>a+b);
      loss+=Math.log(sum)+max-scores[y];
      correct+=Number(scores.indexOf(max)===y);
      n++;
      if(split==='train') {
        const rate=.08/Math.sqrt(1+n/30000);
        xs.forEach((x,i)=>{
          const scale=rate*(Number(i===y)-exp[i]/sum);
          for(let j=0;j<w.length;j++) w[j]+=scale*x[j];
        });
      }
    }
  }
  return {games,n,accuracy:correct/n,loss:loss/n,seconds:(performance.now()-start)/1000};
}
const train=await epoch('train');
writeFileSync(dir+'/model.json',JSON.stringify({version:1,weights:w},null,2));
const report={train,valid:await epoch('valid'),test:await epoch('test')};
writeFileSync(dir+'/fit.json',JSON.stringify(report,null,2));
console.log(report);
