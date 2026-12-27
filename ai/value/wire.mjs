import {packet} from '../history/packet.mjs';
export function wire(o,m,mode) {
  packet(o,m.h,'history');
  const {h,pairs,passes,leaders,seen,pair}=m;
  if(!Array.isArray(m.played)||m.played.some(i=>!Number.isInteger(i)||i<0||i>=54)) throw Error("invalid public history");
  if(![pairs,passes,leaders,seen].every(a=>a.every(Number.isInteger)) || !Number.isInteger(pair))
    throw Error('bad public memory');
  return {o,m:{played:m.played,h,pairs,passes,leaders,seen,pair},mode};
}
