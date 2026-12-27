import {guard} from '../guard/strategy.mjs';
import {describe,actionVector,predict,pressure} from '../value/score.mjs';
import {isHeartThree} from '../../engine/hong3/cards.ts';

export function alternatives(o,m,base) {
  const {seat,heart,diamond,hand,actions,last,counts}=o;
  const has=hand.some(isHeartThree),h=has?seat:heart;
  if((seat!==diamond&&seat!==h)||actions.length<2||actions[0].ids?.length===hand.length||
    hand.length>8||o.opening) return [];
  const mate=seat===diamond?(h===seat?null:h):diamond;
  const order=[1,2,3,4].map(i=>(seat+i)%5).filter(s=>counts[s]);
  const next=order[0],others=order.filter(s=>s!==mate);
  const {bombs,pairs}=pressure(o,m);
  const ctx=[+has,+(seat===diamond),+(h===diamond),+(heart===null),+(mate!==null),
    counts[mate]??0,+(next===mate),+(mate!==null&&last?.seat===mate),hand.length,
    o.finish.length,+(o.finish[0]===mate),counts[next],Math.min(12,...others.map(s=>counts[s])),
    others.filter(s=>counts[s]<=2).length,last?.cards.length??0,counts[last?.seat]??0,
    m.passes[next],m.h.cap[next],m.pairs[next],m.leaders[next],bombs,pairs.length];
  const all=actions.map((_,i)=>describe(o,m,i));
  const picks=new Set([all[0],all.at(-1)]);
  for(const g of [all.filter(a=>a.single&&!a.split),all.filter(a=>a.pair),all.filter(a=>a.close),
    all.filter(a=>a.reveal&&!a.split)]) if(g.length) picks.add(g[0]).add(g.at(-1));
  const vec=a=>[...actionVector(a),+(a.n===counts[mate]),+(a.n===counts[next]),
    +(a.single&&!a.unseen&&!bombs),a.pair?pairs.filter(p=>p>a.power).length:0];
  const prefix=[...ctx,...vec(all[base])];
  return [...picks].filter(a=>a.index!==base).map(a=>({i:a.index,x:[...prefix,...vec(a)]}));
}
export function redPlay(o,m,mode,models) {
  const base=guard(o,m,'D',models).i;
  const options=alternatives(o,m,base);
  if(mode==='redExplore') return {i:base,options};
  let best=.24,i=base;
  for(const a of options) {
    const value=predict(models[mode],a.x);
    if(value>best) {i=a.i;best=value;}
  }
  return {i,changed:i!==base};
}
