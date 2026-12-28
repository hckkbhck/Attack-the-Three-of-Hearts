// The gate never receives sampled distributions, referee state or returns.
export function features(a,b){return [...a.slice(0,30),...b.slice(17,30)];}
export function predict(net,x){
  if(x.length!==net.mean.length||![43,56,60,91].includes(x.length)||!x.every(Number.isFinite))throw Error('invalid gate input');
  let h=x.map((v,i)=>(v-net.mean[i])/net.sd[i]);
  for(let j=0;j<6;j+=2){
    const w=net.arrays[j],z=net.arrays[j+1].slice();
    for(let i=0;i<h.length;i++)for(let k=0;k<z.length;k++)z[k]+=w[i][k]*h[i];
    h=j===4?z:z.map(Math.tanh);
  }
  return h;
}
export function decide(mode,models,a,b){
  if(mode==='rollFirst')return 'search';
  const x=features(a,b);
  const p=[211,317].map(seed=>predict(models[(mode==='rollMax'?'max':'lite')+seed],x));
  const both=(i,t)=>p.every(v=>v[i]>t);
  if(mode==='rollSelective')return both(2,.03)&&both(1,-2)?'search':'keep';
  if(mode==='rollSolo')return a[3]&&both(3,.10)?'switch':'keep';
  if(mode==='rollValueFast')return both(0,.25)?'switch':'keep';
  if(mode==='rollClone')return both(1,-.7)?'switch':'keep';
  if(mode==='rollRank')return both(3,.10)?'switch':'keep';
  if(mode==='rollBlend'&&both(0,.35)&&both(3,.15))return 'switch';
  return both(2,.012)||both(1,-1.8)?'search':'keep';
}
