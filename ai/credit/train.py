"""Group-centered team, win, individual exit, teammate exits and handoff advantages."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json,sys,time
from pathlib import Path
import numpy as np
d=Path(sys.argv[1])
def data(tags):
    groups={}
    for t in tags:
        for p in range(4):
            read=lambda ext:json.loads((d/f'{t}-{p}.{ext}').read_text())
            for (i,seat,pool),((r,a,b),diff,win,first,close,old,new,own,mates) in zip(read('links'),read('samples'),strict=True):
                a[1]=1
                g=groups.setdefault((t,i),[(a,[0]*5)])
                assert g[0][0]==a
                g.append((b,[diff/6,win,own,mates,close]))
    x=[];y=[];weights=[]
    for group in groups.values():
        a,b=zip(*group)
        x.extend(a);y.extend(b-np.mean(b,axis=0));weights.extend([1/len(a)]*len(a))
    print(tags,len(groups),len(y))
    return np.array(x,float),np.array(y),np.array(weights)[:,None]
x,y,weights=data(['pilot46','fit46']);cal,cy,cw=data(['cal46'])
mu=x.mean(0);sd=x.std(0).clip(.25)
x=(x-mu)/sd;cal=(cal-mu)/sd
def train(seed,big):
    begin=time.monotonic()
    h,k=(384,256) if big else (96,64)
    rng=np.random.default_rng(seed)
    params=[rng.normal(size=(60,h))*.08,np.zeros(h),rng.normal(size=(h,k))/np.sqrt(h),np.zeros(k),rng.normal(size=(k,5))*.035,np.zeros(5)]
    w,b,v,c,u,e=params
    def forward(a):
        l=np.tanh(a@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0;m=[p*0 for p in params];s=[p*0 for p in params]
    for epoch in range(6):
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            z=x[i].reshape(-1,60)
            l,q,t=forward(z)
            g=(t-y[i])*[1,1,.5,.5,.15]*weights[i]/weights[i].sum()
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(p,grad) in enumerate(zip(params,[z.T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00065 if big else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        pred=forward(cal)[2]
        print(seed,big,epoch+1,'fit/cal mse',*[np.average((forward(a)[2]-b)**2,axis=0,weights=c.ravel()).tolist() for a,b,c in [(x,y,weights),(cal,cy,cw)]],flush=True)
    name=('deepControl' if big else 'control')+str(seed)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[(cal[:75]*sd+mu).reshape(-1,60).tolist(),pred[:75].reshape(-1,5).tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-begin,flush=True)
for big in [False,True]:
    for seed in [67,173]:train(seed,big)
