import {choose,ally} from '../policy.mjs';
import {createDeck} from '../../engine/core/cards.ts';
import {singleValue,isHeartThree} from '../../engine/hong3/cards.ts';
import v5 from '../v5.json' with {type:'json'};

const deck=createDeck();
const power=id=>singleValue(deck[id],5);
export function summary() {
  return {cap:Array(5).fill(22),high:Array(5).fill(0),last:0,round:0};
}
// Call only after the play has become public. No end-of-game labels.
export function update(h,seat,round,ids,remaining,diamond,counts) {
  if(h.round!==round) h.last=0;
  h.round=round;
  if(h.last && remaining===1) {
    if(counts) {
      const i=bin(h,seat,diamond,h.last);
      counts[2*i]++;
      counts[2*i+1]+=Number(ids.length===1);
    }
    if(!ids.length) h.cap[seat]=Math.min(h.cap[seat],h.last);
  }
  if(ids.length) {
    h.last=ids.length===1 ? power(ids[0]) : 0;
    for(const id of ids) if(power(id)>=15) h.high[seat]++;
  }
}
function bin(h,s,d,v) {
  return (v-5)+17*(Number(s===d)+2*Number(h.high[s]>=2)+4*Number(h.cap[s]<22));
}
// Beta smoothing with a rank-specific empirical prior.
export function fit(counts) {
  return Array.from({length:136},(_,i)=>{
    let n=0,k=0;
    for(let j=i%17;j<136;j+=17) {n+=counts[2*j]; k+=counts[2*j+1];}
    const prior=(k+1)/(n+2);
    return (counts[2*i+1]+12*prior)/(counts[2*i]+12);
  });
}
export function decide(o,h,mode,model) {
  if(mode==='rule') return choose(o,'rule');
  const base=choose(o,v5.weights);
  if(mode==='v5'||o.actions.length===1||o.actions[0].ids?.length===o.hand.length) return base;
  const heart=o.heart??(o.hand.some(isHeartThree)?o.seat:null);
  const red=i=>i===heart||i===o.diamond;
  const enemy=i=>heart!==null ? red(i)!==red(o.seat) :
    (o.seat===o.diamond ? false : i===o.diamond);
  const order=[1,2,3,4].map(k=>(o.seat+k)%5).filter(i=>o.counts[i]);
  const risk=(s,v)=>mode==='static' ? (v<16?.85:.1) :
    h.cap[s]<=v ? 0 : model[bin(h,s,o.diamond,v)];
  const threats=order.filter(s=>enemy(s)&&o.counts[s]===1);
  const old=o.actions[base].ids;
  if(threats.length && (!old || old.length===1)) {
    const oldCard=old??o.last.cards.map(c=>c.id);
    if(oldCard.length!==1) return base;
    // Cover a partner only if the one-card rival still acts before that partner.
    const ahead=threats.filter(s=>old || order.indexOf(s)<order.indexOf(o.last.seat));
    if(!ahead.length) return base;
    const danger=v=>Math.max(...ahead.map(s=>risk(s,v)));
    const before=danger(power(oldCard[0]));
    if(before<.36) return base;
    let best=base,gain=0;
    o.actions.forEach(({ids},i)=>{
      if(!ids) return;
      const card=deck[ids[0]];
      const group=o.hand.filter(c=>card.suit==='J'?c.suit==='J':card.rank===c.rank);
      const split=group.length>ids.length;
      const bomb=ids.length>2 || (ids.length===2&&card.suit==='J');
      const cost=(split?.20:0)+(bomb?.24:0)+(!old?.12:0);
      const diff=before-(ids.length===1?danger(power(ids[0])):0)-cost;
      if(diff>gain+.015) {gain=diff; best=i;}
    });
    return best;
  }
  if(mode==='feed' && !o.last && heart!==null && !threats.length) {
    const next=order[0];
    if(o.counts[next]===1 && !enemy(next)) {
      const i=o.actions.findIndex(a=>a.ids.length===1 && risk(next,power(a.ids[0]))>.65);
      if(i>=0) return i;
    }
  }
  return base;
}
export {ally};
