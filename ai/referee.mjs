import { hong3, estimateScores } from '../engine/hong3.ts';
import { Rng } from '../engine/core/rng.ts';
import { choose, observe, resolve } from './policy.mjs';

const players = Array.from({length:5},(_,i)=>({name:String(i),isBot:true}));
export function game(seed, styles, inspect, replay) {
  let state = hong3.setup({players,seed,options:{}});
  const initial = state.hands.map(hand => hand.map(c=>c.id));
  const dealer = state.dealer, steps = [];
  const rng = new Rng(3000000+seed);
  while (!state.winner) {
    if (steps.length >= 270) throw Error('step limit');
    const o = observe(state);
    const {seat, round} = o;
    const clock = performance.now();
    const id = replay ? replay[steps.length].index : choose(o,styles[seat],rng.next());
    const {index,action,fallback} = resolve(o,id);
    inspect?.(o,index,fallback,performance.now()-clock);
    steps.push({seat,round,index,action,fallback});
    state = hong3.apply(state,seat,action);
  }
  const {heartOwner,diamond,winner,finish} = state;
  return {seed,dealer,initial,styles,steps,heartOwner,diamond,winner,finish,scores:estimateScores(state)};
}
