export function utility(net,x,r) {
  const [w,b,v,c,u]=net.arrays;
  const hidden=(a,m,bias)=>{
    const z=bias.slice();
    for(let i=0;i<a.length;i++) for(let j=0;j<z.length;j++) z[j]+=a[i]*m[i][j];
    return z.map(Math.tanh);
  };
  const h=hidden(x.map((a,i)=>(a-net.mean[i])/net.sd[i]),w,b);
  return hidden(h,v,c).reduce((t,a,i)=>t+a*u[i][r],0);
}
export function permit(nets,mode,[r,a,b],z) {
  const wide=mode.startsWith('rollWide');
  if(wide) mode=mode.replace('Wide','');
  const prefix=wide?'wide':mode==='rollSmall'?'small':['rollBig','rollTight'].includes(mode)?'big':'';
  const delta=key=>utility(nets[prefix+key],b,r)-utility(nets[prefix+key],a,r);
  const value=()=>[91,137].every(i=>delta('value'+i)>.1);
  const policy=()=>[91,137].every(i=>delta('policy'+i)>.3);
  if(mode==='rollTight')return z[0]>.25&&z[5]>z[6]&&value()&&policy();
  if(mode==='rollSmall'||mode==='rollBig')return z[0]>0&&(value()||policy());
  if(mode==='rollValue')return value();
  if(mode==='rollPolicy')return policy();
  if(mode==='rollJoint')return z[0]>.25&&z[5]>z[6]&&(value()||policy());
  throw Error('unknown rollout mode');
}
