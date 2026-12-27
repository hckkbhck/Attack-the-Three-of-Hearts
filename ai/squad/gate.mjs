import {guard} from '../guard/strategy.mjs';
import {describe,actionVector,predict} from '../value/score.mjs';
import {isHeartThree} from '../../engine/hong3/cards.ts';

export function choose(o,m,mode,models) {
  if(!['explore','F','G','F2','G2','H'].includes(mode)) return guard(o,m,mode,models);
  const e=guard(o,m,'E',models);
  if(o.diamond===o.seat||o.heart===o.seat||o.hand.some(isHeartThree)||
    !o.counts[o.diamond]||o.counts[o.diamond]>6||o.hand.length>8||o.actions.length<2) return e;
  const d=guard(o,m,'deep',models);
  if(e.i===d.i) return e;
  const order=[1,2,3,4].map(i=>(o.seat+i)%5).filter(s=>o.counts[s]);
  const x=[+(o.heart===o.diamond),+(o.heart!==null),o.counts[o.diamond],order.indexOf(o.diamond),
    o.hand.length,+(o.last?.seat===o.diamond),o.counts[order[0]],o.finish.length,
    m.h.cap[o.diamond],m.leaders[o.diamond],m.passes[o.diamond],
    ...actionVector(describe(o,m,e.i)),...actionVector(describe(o,m,d.i))];
  if(mode==='explore') return {i:e.i,options:[{i:d.i,x}]};
  if(mode==='H') return x[0]?d:e;
  return predict(models[mode],x)>0?d:e;
}
