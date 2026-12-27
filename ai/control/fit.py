"""Learn joint terminal transitions, seat control and next lead using paired training labels."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json,sys,time
from pathlib import Path
import numpy as np
d=Path(sys.argv[1])
lead='--lead' in sys.argv
def data(tags):
    if lead:tags=[t.replace('25','28') for t in tags]
    rows=sorted(row for t in tags for p in range(4) for row in json.loads((d/f'{t}-{p}.samples').read_text()))
    a=[];y=[]
    for (r,b,c),diff,win,first,close,old,new,prev,nxt,*extra in rows:
        assert new-old==diff and (new>0)-(old>0)==win and (b[30] and c[30] if lead else bool(b[30])!=bool(c[30]))
        a.append(b+c[30:])
        y.append([3*(1+int(np.sign(old)))+1+int(np.sign(new)),diff/4,win,close,*([extra[0],first] if lead else [prev,nxt])])
    x=np.array(a);y=np.array(y)
    assert x.shape==(len(y),56) and np.isfinite(x).all()
    print(tags,len(y),'transitions',np.bincount(y[:,0].astype(int),minlength=9))
    return x,y
x,y=data(['fit25','late25']);cal,cy=data(['cal25'])
mu=x.mean(0);sd=x.std(0).clip(.25)
x=(x-mu)/sd;cal=(cal-mu)/sd
def soft(t):
    v=np.exp(t-t.max(1,keepdims=True))
    return v/v.sum(1,keepdims=True)
def train(seed,big):
    begin=time.monotonic()
    h,k=((640,448) if big else (128,96)) if lead else ((512,384) if big else (96,64))
    rng=np.random.default_rng(seed)
    params=[rng.normal(size=(56,h))*.08,np.zeros(h),rng.normal(size=(h,k))/np.sqrt(h),np.zeros(k),rng.normal(size=(k,14))*.035,np.zeros(14)]
    w,b,v,c,u,e=params
    def forward(a):
        l=np.tanh(a@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0;m=[p*0 for p in params];s=[p*0 for p in params]
    for epoch in range(7):
        losses=[]
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            l,q,t=forward(x[i]);g=np.zeros_like(t)
            labels=y[i,0].astype(int)
            prob=soft(t[:,:9])
            losses.append(-np.log(prob[np.arange(len(i)),labels]).mean())
            g[:,:9]=prob-np.eye(9)[labels]
            g[:,9:12]=np.clip(t[:,9:12]-y[i,1:4],-1,1)
            # No next round is censored, not a failure to regain the lead.
            g[:,12:]=(1/(1+np.exp(-t[:,12:]))-y[i,4:])*(y[i,4:]>=0)
            if lead:
                # Teammate exits and first finisher delta. No reward for reclaiming the lead.
                g[:,12:]=np.clip(t[:,12:]-y[i,4:],-1,1)
                if big:g[:,9:12]*=2
            g/=len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(p,grad) in enumerate(zip(params,[x[i].T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00055 if big else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        print(seed,big,epoch+1,'transition nll',np.mean(losses),flush=True)
    pred=forward(cal)[2];target=np.eye(9)[cy[:,0].astype(int)]
    def loss(temp):
        return -(np.log(soft(pred[:,:9]/temp))*target).sum(1).mean()
    temp=min([.7,.85,1.,1.15,1.3,1.5,2.],key=loss)
    prior=np.bincount(y[:,0].astype(int),minlength=9)/len(y)
    brier=lambda p:((p-target)**2).sum(1).mean()
    print('calibration prior/raw/scaled',brier(prior),brier(soft(pred[:,:9])),brier(soft(pred[:,:9]/temp)),temp)
    name=('deepControl' if big else 'control')+str(seed)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,temperature=temp,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[(cal[:150]*sd+mu).tolist(),pred[:150].tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-begin,flush=True)
for big in [False,True]:
    for seed in [67,173]:train(seed,big)
