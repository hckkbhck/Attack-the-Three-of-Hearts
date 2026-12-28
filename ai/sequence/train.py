"""Fitted terminal values for one, two and three interventions, with equal deal weight."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json,sys,time
from pathlib import Path
from collections import defaultdict
import numpy as np
d=Path(sys.argv[1])
def data(tags):
    a=[];y=[];w=[]
    for tag in tags:
        for p in range(4):
            def read(ext):return json.loads((d/f'{tag}-{p}.{ext}').read_text())
            groups=defaultdict(list)
            for (i,_,_),row in zip(read('links'),read('samples'),strict=True):groups[i].append(row)
            for i,steps in sorted(groups.items()):
                for j,((r,b,c),*_) in enumerate(steps):
                    a.append(b+c[30:]+[j])
                    # If the deal terminates before another eligible decision, all
                    # longer plans receive the last observed outcome, no new replay.
                    targets=[]
                    for h in range(1,4):
                        path=steps[j:j+h]
                        diff=sum(row[1] for row in path)
                        win=sum(row[2] for row in path)
                        relay=sum(row[4] for row in path)
                        targets.extend([diff/6,win,relay])
                    y.append(targets);w.append(1/len(steps))
    x=np.array(a,float);y=np.array(y,float)
    assert x.shape==(len(y),91) and np.isfinite(x).all()
    print(tags,len(y),'distinct features',len(np.unique(x,axis=0)),'depth',np.bincount(x[:,-1].astype(int)))
    return x,y,np.array(w)
x,y,weight=data(['pilot42','fit42']);cal,cy,_=data(['cal42'])
weight/=weight.mean()
mu=x.mean(0);sd=x.std(0).clip(.25)
x=(x-mu)/sd;cal=(cal-mu)/sd
def sigmoid(t):return 1/(1+np.exp(-np.clip(t,-40,40)))
def train(seed,big):
    begin=time.monotonic()
    h,k=(768,512) if big else (128,96)
    rng=np.random.default_rng(seed)
    params=[rng.normal(size=(91,h))*.08,np.zeros(h),rng.normal(size=(h,k))/np.sqrt(h),np.zeros(k),rng.normal(size=(k,9))*.035,np.zeros(9)]
    w,b,v,c,u,e=params
    def forward(a):
        l=np.tanh(a@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0;m=[p*0 for p in params];s=[p*0 for p in params]
    for epoch in range(7):
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            z=x[i];l,q,t=forward(z);g=np.zeros_like(t)
            # Smooth robust score residual, plus victory and handoff derivatives.
            g=np.clip(t-y[i],-1.,1.)*np.tile([1.,1.25,.25],3)
            if big:
                # Additional ranking between adjacent lengths, using realized advantage.
                for j in [0,3]:
                    delta=(y[i,j+3]-y[i,j])+(y[i,j+4]-y[i,j+1])
                    logit=t[:,j+3]-t[:,j]+t[:,j+4]-t[:,j+1]
                    grad=.25*np.minimum(abs(delta),2)*(sigmoid(logit)-(delta>0))
                    g[:,j+3:j+5]+=grad[:,None];g[:,j:j+2]-=grad[:,None]
            g*=weight[i,None]/len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(p,grad) in enumerate(zip(params,[z.T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00065 if big else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        pred=forward(cal)[2]
        print(seed,big,epoch+1,'score MSE',((pred[:,::3]-cy[:,::3])**2).mean(0),'win MSE',((pred[:,1::3]-cy[:,1::3])**2).mean(0),flush=True)
    name=('deepControl' if big else 'control')+str(seed)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[(cal[:150]*sd+mu).tolist(),pred[:150].tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-begin,flush=True)
for big in [False,True]:
    for seed in [67,173]:train(seed,big)
