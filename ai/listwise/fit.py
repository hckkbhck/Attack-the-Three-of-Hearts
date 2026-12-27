"""Group by private replay reference outside the network. Only current seat features enter x."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from collections import defaultdict,Counter
from pathlib import Path
import numpy as np
import json,sys,time
d=Path(sys.argv[1]);large='--large' in sys.argv
groups=[]
for tag in ['fit19']+(['more19'] if large else []):
    by=defaultdict(list)
    for p in range(4):
        path=d/f'{tag}-{p}'
        pairs=json.loads(path.with_suffix('.samples').read_text())
        links=json.loads(path.with_suffix('.links').read_text())
        for row,(ref,*_) in zip(pairs,links,strict=True):by[ref].append(row)
    counts=Counter();changes=Counter()
    for rows in by.values():
        (role,a,_),*_,base,_=rows[0]
        features=[a];scores=[base];bonus=[0.]
        for (r,b,c),diff,win,first,close,old,new in rows:
            assert role==r and a==b and base==old and new-old==diff and c not in features
            features.append(c);scores.append(new);bonus.append(first*.12+close*.35)
            changes[(int(np.sign(old)),int(np.sign(new)))]+=1
        n=len(scores)
        assert n in (3,4)
        counts.update([f'actions{n}',f'role{role}',f'hidden{int(a[1])}',f'ally{int(a[2])}'])
        groups.append((features+[a]*(4-n),scores+[base]*(4-n),bonus+[0.]*(4-n),n,role))
    print(tag,len(by),counts,changes,flush=True)
x,y,bns,sizes,roles=map(np.array,zip(*groups))
mask=np.arange(4)<sizes[:,None]
mu=x[mask].mean(0);sd=x[mask].std(0).clip(.25)
x=(x-mu)/sd
goals=np.stack([y/4,y>=0,y>0],axis=-1)
gain=y/4+.8*(y>=0)+1.4*(y>0)+bns
def soft(v,valid):
    z=np.exp(np.where(valid,v,-1e5)-np.where(valid,v,-1e5).max(1,keepdims=True))
    return z/z.sum(1,keepdims=True)
def train(seed):
    start=time.monotonic()
    h,k=(512,384) if large else (96,64)
    rng=np.random.default_rng(seed)
    w=rng.normal(size=(43,h))*.1;b=np.zeros(h)
    v=rng.normal(size=(h,k))/np.sqrt(h);c=np.zeros(k)
    u=rng.normal(size=(k,5))*.04;e=np.zeros(5)
    params=[w,b,v,c,u,e]
    m=[np.zeros_like(p) for p in params];s=[p.copy() for p in m]
    def forward(i):
        l=np.tanh(x[i]@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0
    for epoch in range(8):
        losses=[]
        for i in np.array_split(rng.permutation(len(x)),max(1,len(x)//128)):
            l,q,t=forward(i)
            valid=mask[i];g=np.zeros_like(t)
            target=soft(gain[i],valid)
            pred=soft(t[:,:,0],valid)
            g[:,:,0]=pred-target
            losses.append(-(target*np.log(pred+1e-8)).sum()/len(i))
            delta=lambda z:z[:,:,None]-z[:,None,:]
            logits=delta(t[:,:,1])
            g[:,:,1]=((1/(1+np.exp(-logits))-.5-.5*np.sign(delta(gain[i])))*valid[:,None,:]).sum(2)/sizes[i,None]
            g[:,:,2]=np.clip(t[:,:,2]-goals[i,:,0],-1,1)
            g[:,:,3:]=1/(1+np.exp(-t[:,:,3:]))-goals[i,:,1:]
            g*=valid[:,:,None]/len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            flat=lambda a:a.reshape(-1,a.shape[-1])
            grads=[flat(x[i]).T@flat(dl),flat(dl).sum(0),flat(l).T@flat(dq),flat(dq).sum(0),flat(q).T@flat(g),flat(g).sum(0)]
            step+=1
            for j,(p,grad) in enumerate(zip(params,grads)):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00045 if large else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        print(seed,epoch+1,'train list cross entropy',np.mean(losses),flush=True)
    net=dict(seed=seed,mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],parameters=sum(p.size for p in params))
    name=('large' if large else 'compact')+str(seed)
    for ext,obj in [('json',net),('verify',[(x[:50]*sd+mu).tolist(),forward(slice(50))[2].tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-start,flush=True)
for seed in [401,619]:train(seed)
