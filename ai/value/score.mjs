import {decide,summary,update} from '../history/model.mjs';
import b from '../history/candidate.json' with {type:'json'};
import {ally} from '../policy.mjs';
import {createDeck} from '../../engine/core/cards.ts';
import {singleValue,pattern,isHeartThree} from '../../engine/hong3/cards.ts';

const deck=createDeck();
export function memory() {
  return {h:summary(),pairs:Array(5).fill(0),passes:Array(5).fill(0),leaders:Array(5).fill(0),
    declines:Array(5).fill(0),spent:Array(5).fill(0),played:[],seen:Array(22).fill(0),pair:0};
}
export function record(m,o,ids) {
  const s=o.seat;
  if(!ids.length&&o.last?.cards?.length===1) m.declines[s]=singleValue(o.last.cards[0],5)+22*Math.min(2,Math.floor(m.spent[s]/4));
  m.spent[s]+=ids.length;
  m.played.push(...ids);
  if(!o.last) m.leaders[s]++;
  if(m.h.round!==o.round) m.pair=0;
  if(!ids.length && m.pair) m.passes[s]++;
  if(ids.length) {
    const cards=ids.map(i=>deck[i]);
    m.pair=Number(pattern(cards,5).kind==='pair');
    m.pairs[s]+=m.pair;
    for(const c of cards) m.seen[singleValue(c,5)]++;
  }
  update(m.h,s,o.round,ids,o.counts[s],o.diamond);
}

const key=c=>c.suit==='J'?0:c.rank;
export function describe(o,m,index) {
  const ids=o.actions[index].ids??[];
  const cards=ids.map(i=>deck[i]);
  const rest=o.hand.filter(c=>!ids.includes(c.id));
  const p=pattern(cards,5);
  const groups=new Set(rest.map(key));
  const split=cards.length>0 && groups.has(key(cards[0]));
  const power=p?.value??0;
  const unseen=p?.kind==='single' ? deck.filter(c=>singleValue(c,5)>power).length-
    m.seen.slice(power+1).reduce((s,n)=>s+n,0)-o.hand.filter(c=>singleValue(c,5)>power).length : 0;
  return {index,n:ids.length,power,split,pair:p?.kind==='pair',bomb:p?.kind==='bomb',
    single:p?.kind==='single',close:groups.size===1,groups:groups.size,unseen,
    rest:rest.length,high:rest.filter(c=>singleValue(c,5)>=16).length,
    pairLeft:rest.length>groups.size,reveal:cards.some(isHeartThree)};
}

export function actionVector(a) {
  return [a.n,a.power,+a.split,+a.pair,+a.bomb,+a.single,+a.close,a.groups,a.unseen,
    a.rest,a.high,+a.pairLeft,+a.reveal];
}

// Aggregate only cards still unseen. Never allocate them to individual seats.
export function pressure(o,m) {
  const ranks=Array(18).fill(4);
  ranks[16]=ranks[17]=1;
  for(const c of o.hand) ranks[c.rank]--;
  for(let value=5;value<=21;value++) {
    const rank=value>=20?value-4:value>=18?3:value>14?value-13:value;
    ranks[rank]-=m.seen[value];
  }
  let bombs=Number(ranks[16]===1 && ranks[17]===1);
  const pairs=[];
  for(let rank=2;rank<=14;rank++) {
    if(ranks[rank]>=3) bombs++;
    if(ranks[rank]>=2) pairs.push(rank<=4?rank+13:rank);
  }
  return {bombs,pairs};
}

export function candidates(o,m,base,extended=true,league=false) {
  const {seat,hand,counts,last,diamond}=o;
  if(o.opening || o.actions.length<2 || o.actions[0].ids?.length===hand.length) return [];
  const heart=o.heart??(hand.some(isHeartThree)?seat:null);
  const red=i=>i===diamond||i===heart;
  const order=[1,2,3,4].map(k=>(seat+k)%5).filter(i=>counts[i]>0);
  const friends=order.filter(i=>heart!==null&&red(i)===red(seat));
  const foes=order.filter(i=>heart!==null?red(i)!==red(seat):i===diamond);
  const mate=friends[0],next=order[0],threat=foes.slice().sort((i,j)=>counts[i]-counts[j])[0];
  const friendly=ally(o)&&counts[last.seat]>0;
  const urgent=counts[threat]<=2;
  const feed=friends.includes(next)&&counts[next]<=2;
  if(hand.length>(league?7:5)&&!urgent&&!feed&&!friendly) return [];
  const all=o.actions.map((_,i)=>describe(o,m,i));
  const a=all[base];
  const alternatives=new Set();
  const add=x=>{if(x&&x.index!==base) alternatives.add(x);};
  if(friendly && a.n) add(all.at(-1));
  if(friendly && !a.n && !urgent) return [];
  const clean=all.filter(x=>x.n&&!x.split);
  if(feed&&!last) add(clean.find(x=>x.n===counts[next]&&!x.bomb));
  if(urgent) {
    add(clean.find(x=>x.n!==counts[threat]&&!x.bomb));
    add(clean.filter(x=>!x.bomb).sort((x,y)=>y.power-x.power)[0]);
  }
  // Taking the lead can leave a single intact group, including a final pair.
  if(hand.length<=5) {
    add(all.filter(x=>x.n&&x.close).sort((x,y)=>y.power-x.power)[0]);
    add(clean.find(x=>x.pair));
    add(clean.filter(x=>x.single).at(-1));
    if(!last) add(clean.find(x=>x.single));
    if(last && a.bomb && !urgent) add(all.at(-1));
  }
  // Do not newly interrupt a live ally merely because the rival has two cards.
  if(extended && friendly && !a.n) return [];
  if(league) {
    // Choice of tempo: pass on an expensive response, lead a low single or pair,
    // or cash a high clean group while preserving a one-play follow-up.
    if(last && a.n && !urgent && (a.power>=14 || a.split || a.bomb)) add(all.at(-1));
    if(!last) {
      add(clean.find(x=>x.single));
      add(clean.find(x=>x.pair));
      add(clean.filter(x=>x.pair).at(-1));
    }
    if(hand.length<=4 || feed || urgent)
      add(clean.filter(x=>x.single).sort((x,y)=>y.power-x.power)[0]);
    if(hand.length<=6) add(clean.find(x=>x.bomb && x.groups<=2));
  }
  const {bombs,pairs}=pressure(o,m);
  const extra=x=>[x.pair?pairs.filter(v=>v>x.power).length:0,
    +(x.close&&x.pair&&!pairs.some(v=>v>x.power)&&!bombs),
    +(x.close&&x.single&&!x.unseen&&!bombs),+(x.pair&&counts[threat]===2),
    +(x.single&&counts[mate]===1),+(x.single&&counts[threat]===1)];
  const ctx=[+!!last,+!!friendly,+urgent,+feed,+red(seat),+(heart===diamond),
    +(heart!==null),o.finish.length,hand.length,order.length,counts[next],counts[mate]??0,
    counts[threat]??0,+(next===threat),last?.cards.length??0,
    m.pairs[seat],m.passes[threat]??0,m.pairs[threat]??0,m.leaders[seat],
    m.leaders[mate]??0,m.h.high[threat]??0,m.passes[mate]??0,
    m.h.cap[threat]??22,counts[last?.seat]??0,m.leaders[threat]??0];
  return [...alternatives].map(x=>({i:x.index,x:[...ctx,...actionVector(a),...actionVector(x),
    +(x.n===counts[threat]),+(x.n===counts[mate]),+(x.close&&x.unseen===0&&x.single),
    ...(extended?[bombs,pairs.length,...extra(a),...extra(x)]:[]) ]}));
}

export function predict(model,x) {
  let sum=model.bias;
  for(const tree of model.trees) {
    let node=0;
    while(tree[node][0]>=0) {
      const [f,t,l,r]=tree[node];
      node=x[f]<=t?l:r;
    }
    sum+=tree[node][1];
  }
  return sum;
}
export function act(o,m,mode,model) {
  const base=decide(o,m.h,mode==='rule'||mode==='v5'?mode:'history',b.model);
  if(['rule','v5','B'].includes(mode)) return {i:base};
  const options=candidates(o,m,base,mode!=='pilot' && model?.features!==54);
  if(mode==='explore'||mode==='pilot') return {i:base,options};
  let i=base,best=model.margin;
  for(const a of options) {
    const value=predict(model,a.x);
    if(value>best) {best=value;i=a.i;}
  }
  return {i,changed:i!==base};
}
