import {predict} from '../budget/gate.mjs';
import {role} from '../neural/policy.mjs';
import {rollout} from '../rollout/play.mjs';
import {ally} from '../policy.mjs';
import {describe,actionVector,pressure} from '../value/score.mjs';
import {singleValue} from '../../engine/hong3/cards.ts';

export function alternatives(o,m,i,late=false){
  const n=o.hand.length,r=role(o);
  if(!o.last||n>8||o.actions.length<2||o.actions.some(a=>a.ids?.length===n))return null;
  const order=[1,2,3,4].map(k=>(o.seat+k)%5).filter(s=>o.counts[s]);
  const friend=ally(o),threat=order.some(s=>o.counts[s]<=2);
  if(late&&n>4&&!friend&&!threat)return null;
  const pass=o.actions.findIndex(a=>a.type==='pass');
  if(pass<0)throw Error('missing pass');
  const moves=o.actions.map((_,j)=>describe(o,m,j));
  const cost=a=>a.power+8*a.split+16*a.bomb-4*a.close;
  const play=i===pass?moves.filter(a=>a.n).sort((a,b)=>cost(a)-cost(b))[0].index:i;
  const j=i===pass?play:pass;
  const prev=o.last.seat,h=o.heart??(r?o.seat:null);
  const team=s=>h!==null&&((s===h||s===o.diamond)===!!r);
  const p=pressure(o,m);
  const ctx=[+(i!==pass),+(o.heart===null),+friend,+(r===2),+threat,+(n<=4),+!!r,
    +(o.seat===o.diamond),n,o.finish.length,o.counts[prev],o.last.cards.length,
    singleValue(o.last.cards[0],5),p.bombs,p.pairs.length,+(prev===o.diamond),
    m.passes[prev],o.counts[o.diamond],...order.flatMap(s=>[o.counts[s],+team(s),m.h.high[s]])];
  while(ctx.length<30)ctx.push(0);
  return {i:j,x:[r,[...ctx,...actionVector(moves[i])],[...ctx,...actionVector(moves[j])]]};
}
export function control(o,m,mode,models){
  const base=rollout(o,m,role(o)?'rollPolicy':'rollJoint',models);
  const option=alternatives(o,m,base.i,mode==='rollControlLate');
  if(!option)return base;
  if(['rollControlFit','rollControlLate'].includes(mode))return {...base,options:[option]};
  const [r,a,b]=option.x;
  const give=!!a[0],friend=!!a[2],guard=mode!=='rollControlValue';
  if(friend&&!give)return base;
  if(guard&&give&&!friend&&(a[10]<=2||r===2))return base;
  if(guard&&!give&&(b[32]||b[34]))return base;
  if(mode==='rollControlBlock'&&give)return base;
  if(mode==='rollControlRelay'&&(!friend||!give))return base;
  const prefix=mode==='rollControlDeep'?'deepControl':'control';
  const allow=[67,173].every(seed=>{
    const net=models[prefix+seed];
    const t=predict(net,a.concat(b.slice(30)));
    if(!guard)return t[9]+1.4*t[10]+.35*t[11]>.12;
    return permit(t,net.temperature,mode);
  });
  return allow?{...base,i:option.i,rankSwitch:true}:base;
}

// Rows are current outcome loss/draw/win. Columns are alternative outcomes.
export function permit(t,temp,mode){
  const z=t.slice(0,9),max=Math.max(...z);
  const e=z.map(v=>Math.exp((v-max)/temp)),sum=e.reduce((a,b)=>a+b,0);
  const p=e.map(v=>v/sum);
  const win=p[2]+p[5]-p[6]-p[7],avoid=p[1]+p[2]-p[3]-p[6];
  const sigmoid=x=>1/(1+Math.exp(-x));
  const lead=sigmoid(t[13])-sigmoid(t[12]);
  const value=t[9]+1.4*win+.8*avoid+.35*t[11];
  if(mode==='rollControlRelay')return win>=-.01&&avoid>=-.01&&t[11]>.01;
  if(mode==='rollControlLead')return lead>.12&&value>.04&&win>=0;
  return value>.1&&win>.01&&avoid>=-.015&&lead>=-.08;
}
