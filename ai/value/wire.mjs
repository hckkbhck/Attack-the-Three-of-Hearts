import {packet} from '../history/packet.mjs';
export function wire(o,m,mode) {
  packet(o,m.h,'history');
  const {h,pairs,passes,leaders,seen,pair}=m;
  if(![pairs,passes,leaders,seen].every(a=>a.every(Number.isInteger)) || !Number.isInteger(pair))
    throw Error('bad public memory');
  return {o,m:{h,pairs,passes,leaders,seen,pair},mode};
}
