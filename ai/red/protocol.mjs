import {roster} from '../squad/protocol.mjs';
export const sizes={redPilot:6000,redDev:2400,redMore:14000,redTune:2400,redTest:6000};
export const opponent=i=>['D','E','deep','G2'][Math.floor(i/2)%4];
export const focal=(s,i)=>i%2?s.diamond:s.heartOwner;
export function redTable(s,i,spec,train) {
  const table=roster(s,i,opponent(i)+'/'+(train?'D':spec));
  table.seat=focal(s,i);
  if(train) table.styles[table.seat]='redExplore';
  return table;
}
