import { readFileSync,writeFileSync } from 'node:fs';
import { game } from './referee.mjs';
import { ally,features } from './policy.mjs';

const [dir,first='8000000',size='2000',...models]=process.argv.slice(2);
const results={};
const rows=[];
for(const name of ['rule',...models]) {
  const policy=name.endsWith('.json')?JSON.parse(readFileSync(name)).weights:name;
  const groups={};
  for(let i=0;i<Number(size);i++) {
    const seat=i%5;
    const styles=Array(5).fill('rule');
    styles[seat]=policy;
    const m={moves:0,illegal:0,help:0,yield:0,finish:0,taken:0,split:0,bombs:0,ms:0};
    const r=game(Number(first)+i,styles,(o,index,fallback,ms)=>{
      if(o.seat!==seat) return;
      m.moves++;
      m.ms+=ms;
      m.illegal+=Number(fallback);
      const a=o.actions[index];
      const x=features(o,a);
      m.split+=x[6];
      m.bombs+=x[5];
      if(o.actions[0].ids?.length===o.hand.length) {
        m.finish++;
        m.taken+=x[2];
      } else if(ally(o) && o.counts[o.last.seat]>0 && o.actions.length>1) {
        m.help++;
        m.yield+=x[0];
      }
    });
    const score=r.scores[seat];
    const role=seat===r.heartOwner ? (seat===r.diamond?'solo':'heart') :
      seat===r.diamond?'diamond':r.heartOwner===r.diamond?'vsSolo':'ordinary';
    rows.push({name,seed:r.seed,seat,role,score,...m});
    for(const key of ['all','seat'+seat,role,['solo','heart','diamond'].includes(role)?'red':'other']) {
      const g=groups[key]??={n:0,win:0,draw:0,loss:0,sum:0};
      g.n++;
      g[score>0?'win':score<0?'loss':'draw']++;
      g.sum+=score;
      for(const k in m) g[k]=(g[k]||0)+m[k];
      g.mean=g.sum/g.n;
    }
  }
  results[name]=groups;
  console.log(name,groups.all);
}
writeFileSync(dir+'/eval-'+first+'.json',JSON.stringify(results,null,2));
writeFileSync(dir+'/rows-'+first+'.jsonl',rows.map(r=>JSON.stringify(r)).join('\n'));
