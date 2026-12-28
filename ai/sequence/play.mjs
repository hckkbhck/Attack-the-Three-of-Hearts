import {predict} from '../budget/gate.mjs';
import {role} from '../neural/policy.mjs';
import {rollout} from '../rollout/play.mjs';
import {describe,actionVector,pressure} from '../value/score.mjs';

// No inference about which unknown seat actually holds the heart.
export function alternative(o,m,i,depth=0){
  const n=o.hand.length,r=role(o);
  if(n>11||o.actions.length<2||o.actions.some(a=>a.ids?.length===n))return null;
  const a=describe(o,m,i);
  if(a.bomb)return null;
  const order=[1,2,3,4].map(k=>(o.seat+k)%5).filter(s=>o.counts[s]);
  const h=o.heart??(r&&o.seat!==o.diamond?o.seat:null);
  const friend=s=>h!==null?((s===h||s===o.diamond)===!!r):!!r&&s===o.diamond;
  const threat=order.some(s=>!friend(s)&&o.counts[s]<=2);
  const alert=order.some(s=>!friend(s)&&o.counts[s]<=3);
  if(!depth&&!alert)return null;
  if(!depth&&o.last&&friend(o.last.seat))return null;
  const candidates=o.actions.map((_,j)=>describe(o,m,j)).filter(x=>x.index!==i&&!x.bomb&&!x.split&&x.n>0);
  // Initial intervention: overtake or lead a stronger single/pair.
  // Afterward try to shed groups or leave an ally in control.
  const cost=x=>depth?x.power+5*x.groups-8*x.close:-x.power;
  const b=depth&&o.last&&a.n&&friend(o.last.seat)
    ?o.actions.map((_,j)=>describe(o,m,j)).find(x=>!x.n)
    :candidates.filter(x=>depth||!a.n||x.n===a.n&&x.power>a.power).sort((x,y)=>cost(x)-cost(y))[0];
  if(!b)return null;
  const p=pressure(o,m);
  const ctx=[+!!o.last,+(o.heart===null),+order.some(s=>friend(s)&&o.counts[s]<=2),+(r===2),+threat,+(n<=4),+!!r,
    +(o.seat===o.diamond),n,o.finish.length,p.bombs,p.pairs.length,...order.flatMap(s=>[o.counts[s],+friend(s),m.h.high[s],m.passes[s]]),o.counts[o.diamond],o.last?o.counts[o.last.seat]:0];
  while(ctx.length<30)ctx.push(0);
  function encode(x){
    const left=Array(17).fill(0);
    for(const c of o.hand)if(!(o.actions[x.index].ids??[]).includes(c.id))left[c.rank-1]++;
    return [...ctx,...actionVector(x),...left];
  }
  return {i:b.index,x:[r,encode(a),encode(b)]};
}


export function sequence(o,m,mode,models){
  const base=rollout(o,m,role(o)?'rollPolicy':'rollJoint',models);
  if(role(o)===2)return base;
  const depth=Number(mode.match(/[012]$/)?.[0]??0);
  const option=alternative(o,m,base.i,depth);
  if(!option)return base;
  if(mode.startsWith('rollSeqFit'))return {...base,options:[option]};
  const [,a,b]=option.x;
  const stem=mode.replace(/[12]$/,'');
  const prefix=stem.endsWith('Deep')?'deepControl':'control';
  const length=stem==='rollSeqOnce'?1:stem==='rollSeqTwo'?2:3;
  const reconsider=stem.includes('Replan');
  if(!depth||reconsider){
    const estimates=[67,173].map(seed=>predict(models[prefix+seed],a.concat(b.slice(30),depth)));
    if(!approve(estimates,depth)){
      return depth?{...base,advance:'rollDone'}:base;
    }
  }
  return {...base,i:option.i,keepChanged:true,advance:depth+1===length?'rollDone':stem+(depth+1)};
}

// Fixed lengths share exactly the same initial trigger. Subsequent votes use
// only newly observed information. A negative vote ends the plan.
export function approve(estimates,depth){
  const k=depth===0?3:0;
  return estimates.every(t=>t[k]+t[k+1]+.12*t[k+2]>.035&&t[k+1]>-.01);
}
