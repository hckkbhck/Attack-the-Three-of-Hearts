import {mkdirSync,writeFileSync,readFileSync,createWriteStream} from 'node:fs';
import {createGzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {once} from 'node:events';
import {Rng} from '../engine/core/rng.ts';
import {game} from './referee.mjs';
import assert from 'node:assert/strict';

const [dir,stage,previous]=process.argv.slice(2);
const version=Number(stage);
const config={
  2:[200000,40,10,250],
  3:[400000,80,10,500],
  4:[1000000,128,15,1000],
  5:[1300000,208,16,1000]
};
assert.ok(dir && Object.hasOwn(config,version),'usage: search.mjs newDir version [prior.json]');
const [start,dims,rounds,batch]=config[version];
const rng=new Rng(7100+version);
const population=20, elite=5;
const prior=previous?JSON.parse(readFileSync(previous)).weights:[];
if(version>=3) assert.ok(prior.length===config[version-1][1] && prior.every(Number.isFinite),
  'expected weights from the immediately previous version');
let center=Array.from({length:dims},(_,j)=>prior[j]??0);
const begin=performance.now();
mkdirSync(dir,{recursive:true});
const out=createGzip({level:1});
const done=pipeline(out,createWriteStream(dir+'/judge.jsonl.gz',{flags:'wx'}));
const history=[];
for(let r=0;r<rounds;r++) {
  const initialSigma={2:.45,3:.25,4:.13,5:.35}[version];
  const sigma=initialSigma*(1-.65*r/rounds);
  const candidates=[];
  for(let p=0;p<population/2;p++) {
    const delta=center.map((_,j)=>version===5 && j<128 ? 0 :
      sigma*Math.sqrt(-2*Math.log(1-rng.next()))*Math.cos(2*Math.PI*rng.next()));
    for(const sign of [-1,1]) candidates.push({weights:center.map((v,j)=>v+sign*delta[j]),utility:0});
  }
  for(let p=0;p<population;p++) {
    const candidate=candidates[p];
    for(let i=0;i<batch;i++) {
      // V4+ uses one fresh deal per mirrored pair and centers paired returns.
      const block=version>=4?r*population/2+Math.floor(p/2):r;
      const seed=start+block*batch+i;
      const seat=i%5;
      const styles=Array(5).fill('rule');
      if(version>=3 && i%4===0) styles[(seat+1)%5]=prior;
      if(version>=4 && i%4===1) styles[(seat+3)%5]=center;
      styles[seat]=candidate.weights;
      const result=game(seed,styles);
      const {steps,initial,scores,winner,finish,dealer}=result;
      assert.ok(steps.every(s=>!s.fallback));
      // Only the seat's scalar reward leaves the referee for optimization.
      candidate.utility+=scores[seat]+Number(scores[seat]>0)*(version===5?5:2);
      const log={seed,r,p,seat,dealer,initial,steps:steps.map(s=>[s.seat,s.round,s.index,s.action.ids??[]]),scores,winner,finish};
      if(!out.write(JSON.stringify(log)+'\n')) await once(out,'drain');
    }
  }
  if(version>=4) for(let p=0;p<population;p+=2) {
    const avg=(candidates[p].utility+candidates[p+1].utility)/2;
    candidates[p].utility-=avg;
    candidates[p+1].utility-=avg;
  }
  const best=[...candidates].sort((a,b)=>b.utility-a.utility).slice(0,elite);
  const before=center;
  center=center.map((v,j)=>version===5 && j<128 ? v : .25*v+.75*best.reduce((s,c)=>s+c.weights[j],0)/elite);
  history.push({r,sigma,before,candidates,center,seconds:(performance.now()-begin)/1000});
  writeFileSync(dir+'/search.json',JSON.stringify({version,start,dims,rounds,batch,population,elite,prior,history}));
  writeFileSync(dir+'/model.json',JSON.stringify({version,weights:center},null,2));
  console.log(r,best[0].utility/batch,history.at(-1).seconds);
}
out.end();
await done;
