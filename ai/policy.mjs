import { hong3, legalPlays } from '../engine/hong3.ts';
import { isHeartThree, pattern } from '../engine/hong3/cards.ts';
import { Rng } from '../engine/core/rng.ts';

// Only the referee calls this. No terminal observations or state references.
export function observe(state) {
  if (state.hands.length !== 5 || state.winner) throw Error('expected active five-seat game');
  return fromView(hong3.view(state, state.turn));
}

function fromView(v) {
  const { seat, hand, counts, last, round, heart, diamond, finish, opening } = v;
  const actions = legalPlays(v).map(ids => ({type:'play', ids}));
  if (last) actions.push({type:'pass'});
  return { seat, hand, counts, last, round, heart, diamond, finish, opening, actions };
}

export function ally(o) {
  const heart = o.heart ?? (o.hand.some(isHeartThree) ? o.seat : null);
  const red = i => i === heart || i === o.diamond;
  return Boolean(o.last && heart !== null && red(o.seat) === red(o.last.seat));
}

export function features(o, a) {
  const cards = (a.ids ?? []).map(id => o.hand.find(c => c.id === id));
  const p = pattern(cards, 5);
  const split = p && o.hand.filter(c => cards[0].suit === 'J'
    ? c.suit === 'J' : c.rank === cards[0].rank).length > cards.length;
  return [+!p, +(!p && ally(o)), +(cards.length === o.hand.length),
    cards.length / 4, (p?.value ?? 0) / 20, +(p?.kind === 'bomb'),
    +!!split, +cards.some(isHeartThree), +(p?.kind === 'pair'),
    +(!p && o.last && o.counts[o.last.seat] <= 1),
    +(!p && o.hand.length <= 2)];
}

export const dot = (w,x) => x.reduce((s,v,i) => s + w[i]*v,0);
export function choose(o, style, random = 0) {
  const a = o.actions;
  if (style === 'rule') {
    const move = hong3.bot({...o, turn:o.seat},o.seat,new Rng(0));
    return a.findIndex(m => JSON.stringify(m) === JSON.stringify(move));
  }
  if (style === 'random') return Math.floor(random*a.length);
  if (a.length === 1) return 0;
  if (typeof style !== 'string') {
    if (style.length >= 40) return rankMove(o,style);
    const scores = a.map(m => dot(style,features(o,m)));
    return scores.indexOf(Math.max(...scores));
  }
  if (a[0].ids.length === o.hand.length) return 0;
  if (style === 'coop' && ally(o)) return a.length-1;
  if (style === 'safe' && o.last && features(o,a[0])[5]) return a.length-1;
  if (style === 'safe') return 0;
  const score = a.map(m => {
    if (!m.ids) return -100;
    const x = features(o,m);
    if (style === 'attack') return x[4]+x[5];
    if (style === 'rush') return x[3];
    return x[3] - x[5] - x[6] - x[4]/10;
  });
  return score.indexOf(Math.max(...score));
}

// Synchronous verification after the referee checks turn version.
export function resolve(o,id) {
  const fallback = !Number.isInteger(id) || !o.actions[id] || id < 0;
  const index = fallback ? choose(o,'rule') : id;
  return {index, fallback, action:o.actions[index]};
}

// Residual policy around the legal-play priorities. The optimizer never sees
// a deal, seat identity, final board, or any other hand.
function rankMove(o,weights) {
  const a=o.actions;
  if (a[0].ids.length===o.hand.length) return 0;
  const friendly=ally(o);
  if (friendly && o.counts[o.last.seat]>0) return a.length-1;
  const leading=!o.last;
  const few=o.hand.length<=4;
  const urgency=o.counts.some((n,i)=>i!==o.seat && n===1);
  const pass=leading ? -Infinity : -8;
  const scores=a.map(m=>{
    if (!m.ids) return pass;
    const cards=m.ids.map(id=>o.hand.find(c=>c.id===id));
    const p=pattern(cards,5);
    const group=o.hand.filter(c=>cards[0].suit==='J'?c.suit==='J':c.rank===cards[0].rank);
    const split=cards.length<group.length;
    const bomb=p.kind==='bomb', pair=p.kind==='pair';
    const broken=split && pattern(group,5).kind==='bomb';
    const power=(p.value-5)/15;
    const base=-power-(broken?6:bomb?4:split?2:0);
    const x=[1,power,+pair,+bomb,+split,+broken,+cards.some(isHeartThree),+(power>=.8)];
    const context=[1,+leading,+few,+urgency,+friendly];
    if(weights.length>=80) context.push(+(o.finish.length>0),
      +(o.heart===null),+(o.diamond===o.seat || o.heart===o.seat || o.hand.some(isHeartThree)),
      +!!(o.last && o.counts[o.last.seat]<=2),+(o.hand.length===2));
    if(weights.length>=128) {
      const heart=o.heart ?? (o.hand.some(isHeartThree)?o.seat:null);
      const red=i=>i===o.diamond || i===heart;
      const next=[1,2,3,4].map(i=>(o.seat+i)%5).find(i=>o.counts[i]>0);
      const friend=heart!==null && red(next)===red(o.seat);
      context.push(+(heart===o.diamond),+(friend && o.counts[next]<=2),
        +(!friend && o.counts[next]===1),+(leading && few),
        +(o.hand.length===3),+(o.last?.cards.length===2));
    }
    // A non-red seat knows its own affiliation even before the heart appears.
    if(weights.length>=208 && o.diamond!==o.seat && o.heart!==o.seat && !o.hand.some(isHeartThree)) {
      const d=o.diamond;
      const next=[1,2,3,4].map(i=>(o.seat+i)%5).find(i=>o.counts[i]>0);
      const threat=o.counts[d]===1;
      const potentialMate=o.heart===null && o.last && o.last.seat!==d;
      context.push(1,+(o.heart===d),+threat,+(next===d),+(o.last?.seat===d),
        +!!potentialMate,+(leading && threat),+(leading && o.counts[d]===2),
        +!!(potentialMate && o.counts[o.last.seat]===1),+(o.finish.length===0));
    }
    let s=base;
    for(let j=0;j<context.length;j++) if(context[j])
      for(let k=0;k<8;k++) s+=weights[j*8+k]*x[k];
    return s;
  });
  return scores.indexOf(Math.max(...scores));
}

// Browser adapter. Only used for local, explicitly opted-in five-seat games.
export function withCandidate(weights) {
  return {...hong3,bot(v,seat,rng) {
    if(v.counts.length===5 && !v.winner && v.seat===v.turn && seat===v.seat) {
      try {
        const o=fromView(v);
        const id=choose(o,weights);
        if(o.actions[id]) return o.actions[id];
      } catch { /* fall back to the original rule policy */ }
    }
    return hong3.bot(v,seat,rng);
  }};
}
