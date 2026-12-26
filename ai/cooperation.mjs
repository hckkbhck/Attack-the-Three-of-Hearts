// Evaluate what happens after yielding, rather than treating every pass as success.
import { game } from './referee.mjs';
import { ally } from './policy.mjs';
import { readFileSync } from 'node:fs';
const [first,size,...files]=process.argv.slice(2);
for(const name of ['rule',...files]) {
  const strategy=name==='rule'?name:JSON.parse(readFileSync(name)).weights;
  const stats={name,first:Number(first),games:Number(size),chances:0,yields:0,
    retained:0,finishedOnLead:0,splitBomb:0,missedFinish:0};
  for(let i=0;i<stats.games;i++) {
    const seat=i%5;
    const players=Array(5).fill('rule');
    players[seat]=strategy;
    let pending=null;
    game(stats.first+i,players,(o,index)=>{
      const ids=o.actions[index].ids??[];
      if(pending && pending.round!==o.round) {
        if(o.seat===pending.ally) {
          stats.retained++;
          if(ids.length===o.hand.length) stats.finishedOnLead++;
        }
        pending=null;
      }
      if(seat!==o.seat) return;
      if(o.actions[0].ids?.length===o.hand.length && ids.length!==o.hand.length) stats.missedFinish++;
      if(ids.length) {
        const card=o.hand.find(c=>c.id===ids[0]);
        const n=o.hand.filter(c=>card.suit==='J'?c.suit==='J':card.rank===c.rank).length;
        if(n>ids.length && (n>=3 || card.suit==='J')) stats.splitBomb++;
      }
      if(ally(o) && o.counts[o.last.seat]>0 && o.actions.length>1 &&
        o.actions[0].ids.length!==o.hand.length) {
        stats.chances++;
        if(!ids.length) {
          stats.yields++;
          pending={round:o.round,ally:o.last.seat};
        }
      }
    });
  }
  console.log(JSON.stringify(stats));
}
