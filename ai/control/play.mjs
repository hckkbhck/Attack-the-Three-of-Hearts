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
  throw Error('control policy not fitted');
}
