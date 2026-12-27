import {choose} from '../squad/gate.mjs';
import {redPlay} from '../red/strategy.mjs';
import {describe,actionVector} from '../value/score.mjs';
import {isHeartThree} from '../../engine/hong3/cards.ts';
import {worlds,risk} from './belief.mjs';

export function role(o) {
  const h=o.hand.some(isHeartThree)?o.seat:o.heart;
  return o.seat===o.diamond?(o.seat===h?2:1):o.seat===h?1:0;
}
function logit(net,x,r) {
  const z=x.map((v,j)=>(v-net.mean[j])/net.sd[j]);
  let y=net.out[r];
  for(let k=0;k<net.bias.length;k++) {
    let a=net.bias[k];
    for(let j=0;j<z.length;j++) a+=net.w[j][k]*z[j];
    y+=net.v[k][r]*Math.tanh(a);
  }
  return y;
}
export function neural(o,m,mode,models,cheap=false) {
  const r=role(o),base=choose(o,m,r?'D':'G2',models).i;
  const hold={i:base};
  if(o.opening||o.hand.length>(mode==='early'?9:7)||o.actions.length<2||o.actions[0].ids?.length===o.hand.length) return hold;
  const other=r?redPlay(o,m,'R',models).i:choose(o,m,'deep',models).i;
  const h=o.hand.some(isHeartThree)?o.seat:o.heart;
  const friend=s=>h!==null&&((s===o.diamond||s===h)===!!r);
  const order=[1,2,3,4].map(i=>(o.seat+i)%5).filter(s=>o.counts[s]);
  const flags=[+(other!==base),+(o.heart===null),+(!!o.last&&friend(o.last.seat)),+(r===2),
    +order.some(s=>o.counts[s]<=2),+(o.hand.length<=4)];
  if(!flags.some(Boolean)) return hold;
  const moves=o.actions.map((_,i)=>describe(o,m,i));
  const alt=other!==base?moves[other]:moves.filter(a=>a.index!==base)
    .sort((a,b)=>priority(b)-priority(a))[0];
  function priority(a) {return 5*a.close+2*a.pair+2*(a.n===0&&flags[2])+a.power/22-2*a.split;}
  const draws=cheap?null:worlds(o,m);
  const ctx=[...flags,+!!r,+(o.seat===o.diamond),o.hand.length,o.finish.length,
    o.counts[o.diamond],o.counts[order[0]],+friend(order[0]),o.last?.cards.length??0,
    Math.min(...order.map(s=>o.counts[s])),m.h.high[order[0]],m.passes[order[0]]];
  const vector=a=>[...ctx,...actionVector(a),...(cheap?[]:risk(o,a,draws))];
  const x=[r,vector(moves[base]),vector(alt)];
  if(mode==='collect8'||mode==='early') return {i:base,options:[{i:alt.index,x}]};
  const net=models[mode];
  if(net.requireConflict&&(!flags[0]||flags[2]||moves[base].close||alt.split)) return hold;
  const change=logit(net,x[2],r)-logit(net,x[1],r)>net.margin;
  return {i:change?alt.index:base,changed:change};
}
export {logit};
