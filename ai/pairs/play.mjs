import {predict} from '../budget/gate.mjs';
import {role} from '../neural/policy.mjs';
import {rollout} from '../rollout/play.mjs';
import {describe,actionVector,pressure} from '../value/score.mjs';

// No inference about which unknown seat actually holds the heart.
export function alternative(o,m,i,late=false){
  const n=o.hand.length,r=role(o);
  if(!o.actions[i].ids?.length||n>11||o.actions.length<2||o.actions.some(a=>a.ids?.length===n))return null;
  const a=describe(o,m,i);
  if(!a.single)return null;
  const order=[1,2,3,4].map(k=>(o.seat+k)%5).filter(s=>o.counts[s]);
  const h=o.heart??(r&&o.seat!==o.diamond?o.seat:null);
  const friend=s=>h!==null?((s===h||s===o.diamond)===!!r):!!r&&s===o.diamond;
  const threat=order.some(s=>!friend(s)&&o.counts[s]<=2);
  if(late&&!threat&&n>5)return null;
  const size=x=>{
    const card=o.hand.find(c=>c.id===o.actions[x.index].ids[0]);
    return o.hand.filter(c=>c.rank===card.rank).length;
  };
  if(size(a)>2)return null;
  const cost=b=>Math.abs(b.power-a.power)-4*b.close;
  const b=o.actions.map((_,j)=>describe(o,m,j)).filter(x=>x.single&&size(x)===3-size(a)&&x.split!==a.split)
    .sort((x,y)=>cost(x)-cost(y))[0];
  if(!b)return null;
  const p=pressure(o,m);
  const ctx=[+!!o.last,+(o.heart===null),+order.some(s=>friend(s)&&o.counts[s]<=2),+(r===2),+threat,+(n<=4),+!!r,
    +(o.seat===o.diamond),n,o.finish.length,p.bombs,p.pairs.length,...order.flatMap(s=>[o.counts[s],+friend(s),m.h.high[s],m.passes[s]]),o.counts[o.diamond],o.last?o.counts[o.last.seat]:0];
  while(ctx.length<30)ctx.push(0);
  function encode(x){
    const left=Array(17).fill(0);
    for(const c of o.hand)if(!o.actions[x.index].ids.includes(c.id))left[c.rank-1]++;
    return [...ctx,...actionVector(x),...left];
  }
  return {i:b.index,x:[r,encode(a),encode(b)]};
}
export function keep(o,m,mode,models){
  const base=rollout(o,m,role(o)?'rollPolicy':'rollJoint',models);
  const option=alternative(o,m,base.i,mode==='rollKeepLate');
  if(!option)return base;
  if(mode==='rollKeepRare')return option.x[1][32]?{...base,options:[option]}:base;
  if(['rollKeepFit','rollKeepLate'].includes(mode))return {...base,options:[option]};
  const [,a,b]=option.x;
  const split=!!a[32],direction=split?-1:1;
  const input=(split?b.concat(a.slice(30)):a.concat(b.slice(30))).concat(+split);
  const allow=mode==='rollKeepAll'?split:[67,173].every(seed=>{
    const net=models[(mode==='rollKeepDeep'?'deepControl':'control')+seed];
    return prefer(predict(net,input),direction,mode,a[4]);
  });
  return allow?{...base,i:option.i,keepChanged:true}:base;
}

// All differences have the same orientation in the training file.
export function prefer(t,sign,mode,short){
  if(t.length!==49||!t.every(Number.isFinite))throw Error('bad distribution');
  function prob(start,n){
    const z=t.slice(start,start+n),mx=Math.max(...z),p=z.map(x=>Math.exp(x-mx));
    const sum=p.reduce((a,b)=>a+b,0);
    return p.map(x=>x/sum);
  }
  const p=prob(0,37),expect=j=>{const q=prob(j,3);return sign*(q[2]-q[0]);};
  const gain=p.reduce((s,v,i)=>s+sign*(i-18)*v,0);
  const win=expect(37),danger=expect(40),loss=expect(43);
  if(mode==='rollKeepMean')return gain+3*win>.05;
  const tail=p.reduce((s,v,i)=>s+Math.min(0,sign*(i-18)+3)*v,0);
  return gain+.25*tail+2*win-loss+.1*expect(46)>.03&&win>=0&&(!short||danger<=0);
}
