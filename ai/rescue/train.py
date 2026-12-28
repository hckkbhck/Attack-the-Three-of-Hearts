"""Paired full-information policy gradients and multistep risk prediction from public vectors."""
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
        assert b[30]==c[30]==1 and b[:30]==c[:30]
        a.append(b+c[30:]+[c[31]-b[31]])
        y.append([diff/6,win,f,g,(new<0)-(old<0),close])
    x=np.array(a,float);y=np.array(y,float)
    assert x.shape==(len(y),91) and np.isfinite(x).all()
    print(tags,len(y),'reverse',int(x[:,32].sum()),'exit labels',y[:,2:4].sum(0))
    return x,y
x,y=data(['fit34','late34','rare34','pilot38','fit38']);cal,cy=data(['cal38'])
# Natural pairs in the old intervention data are scarce. Keep a bounded weight.
weight=1+2*x[:,32]+.5*x[:,3]
weight/=weight.mean()
mu=x.mean(0);sd=x.std(0).clip(.25)
x=(x-mu)/sd;cal=(cal-mu)/sd
def sigmoid(t):return 1/(1+np.exp(-np.clip(t,-40,40)))
def train(seed,big):
    begin=time.monotonic()
    h,k=(512,384) if big else (128,96)
    rng=np.random.default_rng(seed)
    params=[rng.normal(size=(91,h))*.08,np.zeros(h),rng.normal(size=(h,k))/np.sqrt(h),np.zeros(k),rng.normal(size=(k,7))*.035,np.zeros(7)]
    w,b,v,c,u,e=params
    def forward(a):
        l=np.tanh(a@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0;m=[p*0 for p in params];s=[p*0 for p in params]
    for epoch in range(7):
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            z=x[i];l,q,t=forward(z);g=np.zeros_like(t)
            # Two-arm observed reward difference. KL prior keeps the frozen policy
            # unless predicted long-term gains justify changing it.
            adv=y[i,0]+.9*y[i,1]-.25*y[i,4]
            pi=sigmoid(t[:,0])
            g[:,0]=pi*(1-pi)*(.12*(t[:,0]+1.4)-adv)
            g[:,1:3]=.5*np.clip(t[:,1:3]-y[i,:2],-1,1)
            g[:,3:5]=.6*(sigmoid(t[:,3:5])-y[i,2:4])
            g[:,5:]=.15*np.clip(t[:,5:]-y[i,4:],-1,1)
            if big:
                # Direct imitation of the higher-return arm, weighted by margin.
                g[:,0]=(pi-(adv>0))*abs(adv)+.04*(pi-.15)
            g*=weight[i,None]/len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(p,grad) in enumerate(zip(params,[z.T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00065 if big else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        pred=forward(cal)[2]
        print(seed,big,epoch+1,'score MSE',np.mean((pred[:,1]-cy[:,0])**2),'exit Brier',np.mean((sigmoid(pred[:,3:5])-cy[:,2:4])**2),flush=True)
    name=('deepControl' if big else 'control')+str(seed)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[(cal[:150]*sd+mu).tolist(),pred[:150].tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-begin,flush=True)
for big in [False,True]:
    for seed in [67,173]:train(seed,big)
