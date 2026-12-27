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
  const [r,a,b]=option.x;
  if(b[34]||b[32]&&!b[36])return base;
  const prefix=mode==='rollLeadDeep'?'deepControl':'control';
  const allow=[67,173].every(seed=>{
    const net=models[prefix+seed],t=predict(net,a.concat(b.slice(30)));
    const v=t[9]+1.4*t[10]+.3*t[11]+.25*t[12]+.15*t[13];
    if(mode==='rollLeadValue')return v>.035;
    const z=t.slice(0,9),mx=Math.max(...z),e=z.map(x=>Math.exp((x-mx)/net.temperature));
    const p=e.map(x=>x/e.reduce((s,y)=>s+y,0));
    const win=p[2]+p[5]-p[6]-p[7],safe=p[1]+p[2]-p[3]-p[6];
    if(mode==='rollLeadRelay')return r!==2&&t[12]+t[11]>.045&&v>0&&win>=-.005;
    return win>0&&safe>=-.01&&v>.04&&(!a[2]||t[11]+t[12]>=0);
  });
  return allow?{...base,i:option.i,rankSwitch:true}:base;
}
