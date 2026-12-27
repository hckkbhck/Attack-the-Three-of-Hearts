import {predict} from '../budget/gate.mjs';
import {role} from '../neural/policy.mjs';
import {rollout} from '../rollout/play.mjs';
import {describe,actionVector,pressure} from '../value/score.mjs';

export function alternative(o,m,i,late){
  const n=o.hand.length,r=role(o);
  if(o.last||n>9||o.actions.length<2||o.actions.some(a=>a.ids?.length===n))return null;
  const order=[1,2,3,4].map(k=>(o.seat+k)%5).filter(s=>o.counts[s]);
  const threat=order.some(s=>o.counts[s]<=2);
  if(late&&n>5&&!threat)return null;
  const h=o.heart??(r?o.seat:null);
  const team=s=>h!==null&&((s===h||s===o.diamond)===!!r);
  const p=pressure(o,m),moves=o.actions.map((_,j)=>describe(o,m,j)),a=moves[i];
  const cost=b=>b.power+8*b.split-5*b.high-6*b.close+12*(a.n===b.n)-18*b.bomb;
  const b=moves.filter(v=>v.index!==i&&v.n).sort((x,y)=>cost(x)-cost(y))[0];
  if(!b)return null;
  const ctx=[+(a.n!==b.n),+(o.heart===null),+order.some(s=>team(s)&&o.counts[s]<=2),+(r===2),+threat,+(n<=4),+!!r,
    +(o.seat===o.diamond),n,o.finish.length,p.bombs,p.pairs.length,...order.flatMap(s=>[o.counts[s],+team(s),m.h.high[s],m.passes[s]]),o.counts[o.diamond],+(n<=5||threat)];
  while(ctx.length<30)ctx.push(0);
  return {i:b.index,x:[r,[...ctx,...actionVector(a)],[...ctx,...actionVector(b)]]};
}
export function lead(o,m,mode,models){
  const base=rollout(o,m,role(o)?'rollPolicy':'rollJoint',models);
  const option=alternative(o,m,base.i,mode==='rollLeadLate');
  if(!option)return base;
  if(['rollLeadFit','rollLeadLate'].includes(mode))return {...base,options:[option]};
  throw Error('untrained');
}
