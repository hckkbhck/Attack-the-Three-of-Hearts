import {decide as budgetChoice} from '../budget/gate.mjs';
import {weight} from '../response/pass.mjs';
import {permit} from './network.mjs';
import {worlds} from '../neural/belief.mjs';
import {neural,role} from '../neural/policy.mjs';
import {choose as pick} from '../squad/gate.mjs';
import {observe,choose,ally} from '../policy.mjs';
import {hong3,estimateScores} from '../../engine/hong3.ts';
import {isHeartThree,singleValue} from '../../engine/hong3/cards.ts';
import {sortCards} from '../../engine/core/cards.ts';

// No reference to the live referee. Build a simulated board strictly from a seat view.
export function hypothetical(o,world) {
  const hands=Array.from({length:5},()=>[]);
  hands[o.seat]=o.hand;
  for(const {s,hand} of world) hands[s]=sortCards(hand,c=>singleValue(c,5));
  const heartOwner=o.heart??hands.findIndex(a=>a.some(isHeartThree));
  if(heartOwner<0||hands.some((h,i)=>h.length!==o.counts[i])) throw Error('invalid sampled partition');
  return {hands,turn:o.seat,opening:false,round:o.round,last:o.last,finish:o.finish,
    heart:o.heart,diamond:o.diamond,heartOwner,winner:null,dealer:0};
}
export function finish(state,root,move,style) {
  let s=hong3.apply(state,root,move),steps=1;
  while(!s.winner) {
    // Each simulated actor uses only its own observed state, even on later root turns.
    const v=observe(s);
    const i=choose(v,style);
    s=hong3.apply(s,v.seat,v.actions[i]);
    if(++steps>270) throw Error('rollout did not terminate');
  }
  const score=estimateScores(s)[root];
  return [score/3+1.5*(score>0),+(score>0),+(score<0),+(s.finish[0]===root),steps];
}
export function compare(o,m,i,j,n,response) {
  const weights=[];
  const results=worlds(o,m,n).map((w,k)=>{
    weights.push(response?weight(w,m.declines,response):1);
    const state=hypothetical(o,w),style=k%2?'coop':'rule';
    const a=finish(state,o.seat,o.actions[i],style);
    const b=finish(state,o.seat,o.actions[j],style);
    return [...b.map((x,t)=>x-a[t]),+(b[0]>a[0]),+(b[0]<a[0]),a[4]+b[4]];
  });
  return results[0].map((_,k)=>results.reduce((s,x,t)=>s+x[k]*(k===7?1:weights[t]),0)/(k===7?n:weights.reduce((a,b)=>a+b,0)));
}
export function rollout(o,m,mode,models) {
  const r=role(o);
  if(mode==='rollDone')return rollout(o,m,r?'rollPolicy':'rollJoint',models);
  const budget=['rollFirst','rollValueFast','rollRank','rollClone','rollBlend','rollGate','rollMax','rollSelective','rollSolo'].includes(mode);
  const early=budget||['rollCollect','rollSmall','rollBig','rollTight'].includes(mode);
  if(early&&o.hand.length<=4)return rollout(o,m,r?'rollPolicy':'rollJoint',models);
  const weighted=early||mode==='rollWeighted';
  if(weighted&&!early)mode=r?'rollPolicy':'rollJoint';
  const base=()=>pick(o,m,r?'D':'G2',models).i;
  if((early?o.hand.length>9:o.hand.length>4||o.counts.reduce((a,b)=>a+b,0)>16)||o.actions.length<2||
    o.actions[0].ids?.length===o.hand.length||o.opening) return {i:base()};
  const {i,options}=neural(o,m,early?'early':'collect8',models,budget);
  if(!options?.length||(early&&r!==2&&!options[0].x[1][0]&&!options[0].x[1][2]&&!options[0].x[1][4])) return {i};
  if(budget){
    if(ally(o))return {i};
    const [,a,b]=options[0].x;
    const choice=budgetChoice(mode,models,a,b);
    if(choice!=='search')return {i:choice==='switch'?options[0].i:i,changed:choice==='switch',direct:true};
    const result=rollout(o,m,r?'rollTight':'rollSmall',models);
    if(result.trials!==4)throw Error('unexpected search cost');
    return {...result,spent:true};
  }
  const {i:j,x:[,a,b]}=options[0];
  const n=early?4:mode==='roll2'?2:6;
  const z=compare(o,m,i,j,n,weighted?models.response:null);
  const x=[r,[...a,...z.map(v=>-v/2)],[...b,...z.map(v=>v/2)]];
  const summary={trials:n,plies:Math.round(z[7]*n)};
  if(mode==='collect9'||mode==='rollCollect') return {i,options:[{i:j,x}],...summary};
  const change=!ally(o)&&(['roll2','roll6'].includes(mode)?z[0]>.45&&z[5]>z[6]:permit(models,mode,x,z));
  return {i:change?j:i,changed:change,...summary};
}
