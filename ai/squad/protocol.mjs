import assert from 'node:assert/strict';
import {ally} from '../policy.mjs';
export const sizes={demo6:4,swap6:4000,learn6:10000,dev6:2000,scale6:90000,tune6:3000,test6:6000};
export function roster(state,index,spec) {
  const red=Array.from({length:5},(_,s)=>s===state.diamond||s===state.heartOwner);
  let seat=index%5;
  while(red[seat]) seat=(seat+1)%5;
  const [normal,rival]=spec.split('/');
  assert.ok(normal&&rival);
  const styles=red.map((r,s)=>r?rival:normal==='one'?(s===seat?'E':'D'):normal);
  const metrics=styles.map(()=>({moves:0,us:0,chances:0,yields:0,held:0,closed:0,missed:0}));
  return {red,seat,styles,metrics};
}
export function track(g,o,ids,us) {
  const {seat,round}=o;
  if(g.waiting?.round!==round) {
    if(g.waiting?.leader===seat) {
      const m=g.metrics[g.waiting.source];
      m.held++;
      if(ids.length===o.hand.length) m.closed++;
    }
    g.waiting=null;
  }
  const m=g.metrics[seat];
  m.moves++;
  m.us+=us;
  if(o.actions[0].ids?.length===o.hand.length) m.missed+=+(ids.length!==o.hand.length);
  else if(ally(o)&&o.counts[o.last.seat]>0&&o.actions.length>1) {
    m.chances++;
    // One handoff per round, credited to the first ally who yielded.
    if(!ids.length) {
      m.yields++;
      g.waiting??={source:seat,leader:o.last.seat,round};
    }
  }
  if(ids.length) g.waiting=null;
}
