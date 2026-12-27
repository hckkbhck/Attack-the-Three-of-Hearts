// Exchangeable unseen ranks conditional on public counts. No actual deal input.
import {createDeck} from '../../engine/core/cards.ts';
import {singleValue,pattern,beats} from '../../engine/hong3/cards.ts';
const deck=createDeck();
export function worlds(o,m,n=12) {
  const known=new Set([...m.played,...o.hand.map(c=>c.id)]);
  const unknown=deck.filter(c=>!known.has(c.id));
  if(unknown.length!==o.counts.reduce((n,c)=>n+c,0)-o.hand.length) throw Error('inconsistent history');
  const fixed=unknown.findIndex(c=>singleValue(c,5)===18);
  const diamond=fixed<0?null:unknown.splice(fixed,1)[0];
  const order=[1,2,3,4].map(i=>(o.seat+i)%5).filter(s=>o.counts[s]);
  // Reproducible quadrature, independent of game RNG and index.
  let z=73917;
  return Array.from({length:n},()=>{
    const bag=unknown.slice();
    for(let i=bag.length-1;i>0;i--) {
      z=(Math.imul(1664525,z)+1013904223)>>>0;
      const j=Math.floor((i+1)*z/4294967296);
      [bag[i],bag[j]]=[bag[j],bag[i]];
    }
    return order.map(s=>{
      const hand=diamond&&s===o.diamond?[diamond]:[];
      hand.push(...bag.splice(0,o.counts[s]-hand.length));
      if(hand.length!==o.counts[s]) throw Error('inconsistent public counts');
      return {s,hand};
    });
  });
}
export function risk(o,a,draws) {
  const p=a.n?pattern(o.actions[a.index].ids.map(i=>deck[i]),5):pattern(o.last.cards,5);
  let immediate=0,answer=0,exit=0,solo=0;
  for(const world of draws) {
    let taken=false;
    for(const {s,hand} of world) {
      if(s===o.diamond&&hand.some(c=>singleValue(c,5)===19)) solo++;
      if(taken||(!a.n&&s===o.last.seat)) continue;
      const groups=new Map();
      for(const c of hand) {
        const k=c.suit==='J'?0:c.rank;
        if(!groups.has(k)) groups.set(k,[]);
        groups.get(k).push(c);
      }
      const can=cards=>{const q=pattern(cards,5);return q&&beats(q,p);};
      if(can(hand)) exit++;
      if(hand.some(c=>can([c]))||[...groups.values()].some(g=>[2,3,4].some(n=>g.length>=n&&can(g.slice(0,n))))) {
        answer++;immediate+=+(s===world[0].s);taken=true;
      }
    }
  }
  return [immediate,answer,exit,solo].map(v=>v/draws.length);
}
