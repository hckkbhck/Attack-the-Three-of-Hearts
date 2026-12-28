"""Paired split minus preserve distribution with optional ranked probability loss."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json,sys,time
from pathlib import Path
import numpy as np
d=Path(sys.argv[1])
def data(tags):
    rows=sorted(row for t in tags for p in range(4) for row in json.loads((d/f'{t}-{p}.samples').read_text()))
    a=[];y=[]
    for (r,b,c),diff,win,first,close,old,new,f,g in rows:
        split=b[32];sign=1-2*split
        assert split!=c[32] and b[30]==c[30]==1
        a.append((c+b[30:] if split else b+c[30:])+[split])
        y.append([18+sign*diff,1+sign*win,1+sign*(g-f),1+sign*((new<0)-(old<0)),1+int(np.sign(sign*close))])
    x=np.array(a,float);y=np.array(y,int)
    assert x.shape==(len(y),91) and np.isfinite(x).all() and 0<=y[:,0].min()<=y[:,0].max()<=36
    print(tags,len(y),np.bincount(y[:,0],minlength=37))
    return x,y
x,y=data(['fit34','late34']);cal,cy=data(['cal34'])
mu=x.mean(0);sd=x.std(0).clip(.25)
x=(x-mu)/sd;cal=(cal-mu)/sd
def soft(t):
    e=np.exp(t-t.max(1,keepdims=True))
    return e/e.sum(1,keepdims=True)
def train(seed,big):
    begin=time.monotonic()
    h,k=(448,320) if big else (112,80)
    rng=np.random.default_rng(seed)
    params=[rng.normal(size=(91,h))*.08,np.zeros(h),rng.normal(size=(h,k))/np.sqrt(h),np.zeros(k),rng.normal(size=(k,49))*.035,np.zeros(49)]
    w,b,v,c,u,e=params
    def forward(a):
        l=np.tanh(a@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0;m=[p*0 for p in params];s=[p*0 for p in params]
    for epoch in range(7):
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            z=x[i];l,q,t=forward(z);g=np.zeros_like(t)
            for j,(lo,hi) in enumerate([(0,37),(37,40),(40,43),(43,46),(46,49)]):
                p=soft(t[:,lo:hi]);res=p-np.eye(hi-lo)[y[i,j]]
                g[:,lo:hi]=res*[1,.7,.6,.5,.15][j]
                if big and not j:
                    # Cumulative error gradient through the probability simplex.
                    vjp=np.cumsum(np.cumsum(res,1)[:,::-1],1)[:,::-1]
                    g[:,:37]+=.6*p*(vjp-(p*vjp).sum(1,keepdims=True))
            g/=len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(p,grad) in enumerate(zip(params,[z.T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00065 if big else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        pred=forward(cal)[2]
        p=soft(pred[:,:37])
        print(seed,big,epoch+1,'RPS',np.mean((np.cumsum(p-np.eye(37)[cy[:,0]],1)**2).sum(1)),'MSE',np.mean((p@np.arange(37)-cy[:,0])**2),flush=True)
    name=('deepControl' if big else 'control')+str(seed)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[(cal[:150]*sd+mu).tolist(),pred[:150].tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-begin,flush=True)
for big in [False,True]:
    for seed in [67,173]:train(seed,big)
