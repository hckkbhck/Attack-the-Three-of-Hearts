import {predict} from '../budget/gate.mjs';
import {role} from '../neural/policy.mjs';
import {rollout} from '../rollout/play.mjs';
import {describe,actionVector,pressure} from '../value/score.mjs';

// No inference about which unknown seat actually holds the heart.
export function alternative(o,m,i,late=false){
  const n=o.hand.length,r=role(o);
  if(!o.actions[i].ids?.length||n>9||o.actions.length<2||o.actions.some(a=>a.ids?.length===n))return null;
  const a=describe(o,m,i);
  if(!a.single&&!a.pair)return null;
  const order=[1,2,3,4].map(k=>(o.seat+k)%5).filter(s=>o.counts[s]);
  const h=o.heart??(r&&o.seat!==o.diamond?o.seat:null);
  const friend=s=>h!==null?((s===h||s===o.diamond)===!!r):!!r&&s===o.diamond;
  const threat=order.some(s=>!friend(s)&&o.counts[s]<=2);
  if(late&&!threat&&n>4&&!a.split)return null;
  const cost=b=>20*b.split+Math.abs(b.power-a.power)-4*b.close;
  const b=o.actions.map((_,j)=>describe(o,m,j)).filter(x=>x.n===a.n&&!x.bomb&&x.power!==a.power)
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
export function shape(o,m,mode,models){
  const base=rollout(o,m,role(o)?'rollPolicy':'rollJoint',models);
  const option=alternative(o,m,base.i,mode==='rollShapeLate');
  if(!option)return base;
  if(['rollShapeFit','rollShapeLate'].includes(mode))return {...base,options:[option]};
  const [,a,b]=option.x;
  if(b[32]||a[36]&&!b[36])return base;
  if(mode==='rollShapeStopDeep'&&(!a[0]||!a[4]||!a[6]))return base;
  const prefix=mode.endsWith('Deep')?'deepControl':'control';
  const sigmoid=x=>1/(1+Math.exp(-x));
  const allow=[67,173].every(seed=>{
    const net=models[prefix+seed];
    const x=predict(net,a),y=predict(net,b);
    const diff=j=>sigmoid(y[j])-sigmoid(x[j]);
    const gain=y[0]-x[0],pref=y[5]-x[5];
    if(mode==='rollShapePair')return gain>.04&&pref>.04;
    if(a[4]&&(diff(4)>0||diff(2)>0))return false;
    return gain>.015&&pref>0&&diff(1)>0&&diff(3)>=0&&diff(4)<.01;
  });
  return allow?{...base,i:option.i,rankSwitch:true}:base;
}
