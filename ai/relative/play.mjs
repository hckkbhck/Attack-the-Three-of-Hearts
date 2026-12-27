import {predict} from '../budget/gate.mjs';
export function relative(items,mode,models){
  const b=items[0].v;
  let best=mode==='rollDeltaLoose'?.06:.15,index=0;
  for(const item of items.slice(1)){
    if(item.v[32])continue;
    const x=b.concat(item.v.slice(30).map((z,i)=>z-b[i+30]));
    const votes=[821,907].map(seed=>{
      const [points,win,avoid,relay,first]=predict(models['delta'+seed],x);
      if(mode==='rollDeltaWin'&&(win<.035||avoid<-.02))return -Infinity;
      if(mode==='rollDeltaTeam'&&(relay<.025||win<-.01||avoid<-.02))return -Infinity;
      return points+1.4*win+.8*avoid+.35*relay+.12*first;
    });
    const gain=Math.min(...votes);
    if(gain>best){best=gain;index=item.i;}
  }
  return best>(mode==='rollDeltaLoose'?.06:.15)?index:null;
}
