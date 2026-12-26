import {play} from '../league/strategy.mjs';
import {describe,actionVector,predict,pressure} from '../value/score.mjs';
import {isHeartThree,pattern} from '../../engine/hong3/cards.ts';

export function options(o,m,base) {
  const {seat,diamond:d,heart:h,counts:c,last,hand,actions}=o;
  if(seat===d||seat===h||hand.some(isHeartThree)||!c[d]||actions.length<2||
    actions[0].ids?.length===hand.length||hand.length>8||c[d]>6) return [];
  const order=[1,2,3,4].map(k=>(seat+k)%5).filter(s=>c[s]);
  const before=order.slice(0,order.indexOf(d));
  const mates=order.filter(s=>h!==null&&s!==h&&s!==d);
  const {bombs,pairs}=pressure(o,m);
  const table=last?pattern(last.cards,5):null;
  const ctx=[+(d===h),+(h!==null),c[d],before.length,hand.length,
    +(last?.seat===d),+mates.includes(last?.seat),c[last?.seat]??0,
    table?.value??0,last?.cards.length??0,m.h.high[d],m.passes[d],m.pairs[d],
    m.leaders[d],m.h.cap[d],bombs,pairs.length,o.finish.length,
    Math.min(12,...mates.map(s=>c[s])),c[order[0]],+mates.includes(order[0]),
    before.filter(s=>c[s]<=2).length,order.length];
  const all=actions.map((_,i)=>describe(o,m,i));
  const vector=a=>[...actionVector(a),+(a.n===c[d]),+mates.some(s=>c[s]===a.n),
    +(a.n===c[order[0]]),a.pair?pairs.filter(p=>p>a.power).length:0,
    +(a.single&&!a.unseen&&!bombs),+(a.close&&a.n!==c[d])];
  const picks=new Set([all[0],all.at(-1)]);
  for(const group of [all.filter(a=>a.single),all.filter(a=>a.pair),all.filter(a=>a.close)]) {
    if(group.length) picks.add(group.at(-1)).add(group[0]);
  }
  const prefix=[...ctx,...vector(all[base])];
  return [...picks].filter(a=>a.index!==base).map(a=>({i:a.index,x:[...prefix,...vector(a)]}));
}
export function guard(o,m,mode,models) {
  if(['C','B','rule','v5','D'].includes(mode)) return play(o,m,mode,models);
  const base=play(o,m,'D',models).i;
  const choices=options(o,m,base);
  if(mode==='explore') return {i:base,options:choices};
  const model=models[mode];
  let i=base,best=model.margin;
  for(const a of choices) {
    const v=predict(model,a.x);
    if(v>best) {best=v;i=a.i;}
  }
  return {i,changed:i!==base};
}
