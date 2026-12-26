import {act,candidates,predict} from '../value/score.mjs';
import {createDeck} from '../../engine/core/cards.ts';
import {singleValue} from '../../engine/hong3/cards.ts';

const deck=createDeck();
function context(o,m) {
  const order=[1,2,3,4].map(i=>(o.seat+i)%5).filter(s=>o.counts[s]);
  const next=order[0],d=o.diamond;
  return [o.counts[d],+(d===next),m.h.high[d],m.passes[next],m.pairs[next],
    m.leaders[next],m.h.high[next],m.h.cap[next],order.filter(s=>o.counts[s]===1).length,
    order.filter(s=>o.counts[s]===2).length,m.pairs[o.seat],m.h.high[o.seat],
    o.last?singleValue(o.last.cards[0],5):0,o.finish.includes(d)?1:0,
    +o.finish.includes(o.heart),m.seen.slice(16).reduce((a,b)=>a+b,0)];
}
function after(o,action) {
  const ids=action.ids??[];
  const remaining=o.hand.filter(c=>!ids.includes(c.id));
  const groups=new Map();
  for(const c of remaining) {
    const k=c.suit==='J'?0:c.rank;
    groups.set(k,(groups.get(k)??0)+1);
  }
  const values=remaining.map(c=>singleValue(c,5));
  return [Math.min(22,...values),Math.max(0,...values),values.filter(v=>v<11).length,
    [...groups.values()].filter(n=>n===2).length,[...groups.values()].filter(n=>n>=3).length,
    ids.length?singleValue(deck[ids[0]],5):0];
}
export function play(o,m,mode,models) {
  if(['rule','v5','B'].includes(mode)) return act(o,m,mode);
  const {i:base}=act(o,m,'C',models.C);
  if(mode==='C') return {i:base};
  const options=candidates(o,m,base,true,true);
  if(!options.length) return {i:base};
  const extra=[...context(o,m),...after(o,o.actions[base])];
  for(const a of options) a.x.push(...extra,...after(o,o.actions[a.i]));
  if(mode==='explore') return {i:base,options};
  const model=models[mode];
  let i=base,best=model.margin;
  for(const a of options) {
    const v=predict(model,a.x);
    if(v>best) {i=a.i;best=v;}
  }
  return {i,changed:i!==base};
}
