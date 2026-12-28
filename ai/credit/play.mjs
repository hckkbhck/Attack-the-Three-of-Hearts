import {predict} from '../budget/gate.mjs';
import {role} from '../neural/policy.mjs';
import {rollout} from '../rollout/play.mjs';
import {describe,actionVector,pressure} from '../value/score.mjs';

// Both red cards must be public before any seat participates.
export function choices(o,m,i){
  if(o.heart==null||o.heart===o.diamond||o.actions.length<2||
     o.actions.some(a=>a.ids?.length===o.hand.length))return [];
  const r=role(o),friend=s=>((s===o.heart||s===o.diamond)===!!r);
  const seats=[1,2,3,4].map(k=>(o.seat+k)%5);
  const mates=seats.filter(s=>friend(s)&&o.counts[s]);
  if(!mates.length||o.last&&!friend(o.last.seat))return [];
  const a=describe(o,m,i);
  if(a.bomb)return [];
  const alternatives=o.actions.map((_,j)=>describe(o,m,j))
    .filter(x=>x.index!==i&&!x.bomb&&!x.split)
    .sort((x,y)=>(x.power-5*x.close)-(y.power-5*y.close));
  const distinct=new Map();
  for(const b of alternatives)if(!distinct.has(b.n))distinct.set(b.n,b);
  if(alternatives.length>1)distinct.set('high',alternatives.at(-1));
  const p=pressure(o,m);
  const ctx=[+!!o.last,0,1,0,+seats.some(s=>!friend(s)&&o.counts[s]>0&&o.counts[s]<=2),
    +(o.hand.length<=4),+!!r,+(o.seat===o.diamond),o.hand.length,o.finish.length,
    p.bombs,p.pairs.length,...seats.flatMap(s=>[o.counts[s],+friend(s),m.h.high[s],m.passes[s]]),
    Math.min(...mates.map(s=>o.counts[s])),o.last?o.counts[o.last.seat]:-1];
  function encode(x){
    const left=Array(17).fill(0);
    for(const c of o.hand)if(!(o.actions[x.index].ids??[]).includes(c.id))left[c.rank-1]++;
    return [...ctx,...actionVector(x),...left];
  }
  return [...new Set(distinct.values())].slice(0,3).map(b=>({i:b.index,x:[r,encode(a),encode(b)]}));
}
export function credit(o,m,mode,models){
  const base=rollout(o,m,role(o)?'rollPolicy':'rollJoint',models);
  const options=choices(o,m,base.i);
  if(!options.length)return base;
  if(mode==='rollCreditHolderFit')return o.last&&o.counts[o.last.seat]>0&&!o.actions[base.i].ids?.length?{...base,options}:base;
  if(mode==='rollCreditFit')return {...base,options};
  const a=options[0].x[1].slice();
  a[1]=1;
  const prefix=mode.endsWith('Deep')?'deepControl':'control';
  const score=x=>[67,173].reduce((sum,seed)=>{
    const [points,win,self,mates,relay]=predict(models[prefix+seed],x);
    return sum+(mode.endsWith('Self')?self:mode.endsWith('Team')?points+win:
      points+win+.25*self+.35*mates+.1*relay);
  },0);
  let best=score(a),i=base.i;
  for(const option of options){
    const value=score(option.x[2]);
    if(value>best){best=value;i=option.i;}
  }
  return i===base.i?base:{...base,i,keepChanged:true};
}
