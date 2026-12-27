import {singleValue} from '../../engine/hong3/cards.ts';
export function bin(power,played){return power+22*Math.min(2,Math.floor(played/4));}
// Soft evidence only. A pass with a playable card remains possible.
export function weight(world,declines,response){
  let w=1;
  for(const {s,hand} of world){
    const k=declines[s];
    if(k&&hand.some(c=>singleValue(c,5)>k%22)) w*=1-response[k];
  }
  return Math.max(.05,w);
}
