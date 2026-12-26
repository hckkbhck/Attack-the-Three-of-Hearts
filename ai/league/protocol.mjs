import {freeze} from '../value/deal.mjs';
export const sizes={smoke4:40,wave1:12000,wave2:48000,tune1:2500,tune2:4000,holdout:12000};
export const freezeLeague=dir=>freeze(dir,false,sizes);
export function lineup(index,mode,wave2,guard=false) {
  const seat=index%5,pool=Math.floor(index/5)%5;
  const p=guard?'D':wave2?'previous':'C';
  const opponents=[Array(4).fill('C'),Array(4).fill(guard||wave2?p:'B'),Array(4).fill('v5'),
    ['C','B','v5','rule'],[p,'C','B','v5']][pool];
  const offset=Math.floor(index/25)%4;
  const styles=[];
  styles[seat]=mode;
  for(let j=0;j<4;j++) styles[(seat+1+j)%5]=opponents[(j+offset)%4];
  return {seat,pool,styles};
}
