import {relative} from '../relative/play.mjs';
import {predict} from '../budget/gate.mjs';
import {rollout} from '../rollout/play.mjs';
import {role} from '../neural/policy.mjs';
import {actionVector,describe,pressure} from '../value/score.mjs';
import {ally} from '../policy.mjs';

export function group(o,m,base,late=false){
  const r=role(o),n=o.hand.length;
  if(o.opening||o.actions.length<3||n>8||o.actions.some(a=>a.ids?.length===n))return [];
  const order=[1,2,3,4].map(i=>(o.seat+i)%5).filter(s=>o.counts[s]);
  const friend=!!ally(o),threat=order.some(s=>o.counts[s]<=2);
  if(late&&n>5&&!friend&&!threat&&r!==2)return [];
  const known=o.heart??(r?o.seat:null);
  const team=s=>known!==null&&((s===o.diamond||s===known)===!!r);
  const all=o.actions.map((_,i)=>describe(o,m,i));
  const p=pressure(o,m);
  const ctx=[+!!o.last,+(o.heart===null),+friend,+(r===2),+threat,+(n<=4),+!!r,
    +(o.diamond===o.seat),n,o.finish.length,o.counts[o.diamond],o.last?.cards.length??0,
    p.bombs,p.pairs.length,...order.flatMap(s=>[o.counts[s],+team(s),m.passes[s],m.h.high[s]])];
  while(ctx.length<30)ctx.push(0);
  const items=[],keys=new Set();
  function add(a){
    const v=actionVector(a),k=v.join(',');
    if(keys.has(k)||items.length===4)return;
    keys.add(k);
    items.push({i:a.index,v:[...ctx,...v]});
  }
  add(all[base]);
  const best=score=>all.slice().sort((a,b)=>score(b)-score(a));
  for(const a of all)if(!a.n)add(a);
  add(best(a=>10*a.close+3*a.pair-4*a.split-a.power/25-2*a.bomb)[0]);
  add(best(a=>a.power-6*a.split-4*a.bomb)[0]);
  for(const a of best(a=>2*a.n-5*a.split-a.power/20))add(a);
  return items.length>=3?items:[];
}
export function ranked(o,m,mode,models){
  const r=role(o);
  const base=rollout(o,m,r?'rollPolicy':'rollJoint',models);
  const items=group(o,m,base.i,mode==='rollGatherLate');
  if(!items.length)return base;
  if(mode.startsWith('rollGather'))return {...base,options:items.slice(1).map(a=>({i:a.i,x:[r,items[0].v,a.v]}))};
  if(o.hand.length<=4)return base;
  if(mode.startsWith('rollDelta')){
    if(ally(o))return base;
    const i=relative(items,mode,models);
    return i===null?base:{...base,i,rankSwitch:true};
  }
  const relay=mode.startsWith('rollRelay');
  const safe=mode.startsWith('rollSafe')||relay;
  if(mode.startsWith('rollSoloList')&&r!==2)return base;
  if(ally(o)&&(!relay||!o.actions[base.i].ids?.length))return base;
  const wide=mode.endsWith('Wide');
  const sigmoid=x=>1/(1+Math.exp(-x));
  const score=([list,pair,value,save,win])=>{
    if(safe)return .5*(list+pair);
    if(mode.startsWith('rollList')||mode.startsWith('rollSoloList'))return list;
    if(mode.startsWith('rollPair'))return pair;
    return value+.8*sigmoid(save)+1.4*sigmoid(win);
  };
  const predictions=[401,619].map(s=>items.map(a=>predict(models[(wide?'large':'compact')+s],a.v)));
  const gains=items.map((a,j)=>Math.min(...predictions.map(v=>score(v[j])-score(v[0]))));
  const k=gains.indexOf(Math.max(...gains));
  if(!k||gains[k]<(mode.startsWith('rollPair')?.20:.12))return base;
  if(safe){
    // Never split a group. Protect both non-loss and win estimates.
    if(items[k].v[32]||predictions.some(v=>v[k][3]<v[0][3]-.03||v[k][4]<v[0][4]-.03))return base;
    if(ally(o)&&o.actions[items[k].i].ids?.length)return base;
    if(relay&&!ally(o)){
      const next=[1,2,3,4].map(i=>(o.seat+i)%5).find(s=>o.counts[s]);
      if(!items[0].v[15]||o.counts[next]>3)return base;
    }
  }
  return {...base,i:items[k].i,rankSwitch:true};

}
