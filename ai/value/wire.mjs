import {packet} from '../history/packet.mjs';
export function wire(o,m,mode) {
  packet(o,m.h,'history');
  const {h,pairs,passes,leaders,seen,pair}=m;
  if(!Array.isArray(m.played)||m.played.some(i=>!Number.isInteger(i)||i<0||i>=54)) throw Error("invalid public history");
  if(![pairs,passes,leaders,seen].every(a=>a.every(Number.isInteger)) || !Number.isInteger(pair))
    throw Error('bad public memory');
  if(!Array.isArray(m.declines)||m.declines.length!==5||!m.declines.every(k=>Number.isInteger(k)&&k>=0&&k<66))throw Error('bad declines');
  if(!Array.isArray(m.spent)||m.spent.length!==5||!m.spent.every(k=>Number.isInteger(k)&&k>=0&&k<=11)||m.spent.reduce((a,b)=>a+b,0)!==m.played.length)throw Error('bad spent counts');
  return {o,m:{spent:m.spent,declines:m.declines,played:m.played,h,pairs,passes,leaders,seen,pair},mode};
}
