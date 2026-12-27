"""Shared utility for same-pattern alternatives. Paired outcome differences only."""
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
        a.append([b,c])
        y.append([[q/4,q>0,q<0,z,q<=-4] for q,z in [(old,f),(new,g)]])
    x=np.array(a,float);y=np.array(y,float)
    assert x.shape==(len(y),2,60) and np.isfinite(x).all()
    print(tags,len(y))
    return x,y
x,y=data(['fit31','late31']);cal,cy=data(['cal31'])
mu=x.mean((0,1));sd=x.std((0,1)).clip(.25)
x=(x-mu)/sd;cal=(cal-mu)/sd
def sigmoid(t):return 1/(1+np.exp(-t))
def train(seed,big):
    begin=time.monotonic()
    h,k=(384,256) if big else (96,64)
    rng=np.random.default_rng(seed)
    params=[rng.normal(size=(60,h))*.08,np.zeros(h),rng.normal(size=(h,k))/np.sqrt(h),np.zeros(k),rng.normal(size=(k,6))*.035,np.zeros(6)]
    w,b,v,c,u,e=params
    def forward(a):
        l=np.tanh(a@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0;m=[p*0 for p in params];s=[p*0 for p in params]
    for epoch in range(6):
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            z=x[i].reshape(-1,60)
            l,q,t=forward(z)
            t=t.reshape(-1,2,6);g=np.zeros_like(t)
            g[:,:,1:5]=.25*(sigmoid(t[:,:,1:5])-y[i,:,1:])
            delta=y[i,1,0]-y[i,0,0]
            error=t[:,1,0]-t[:,0,0]-delta
            g[:,1,0]=np.clip(error,-1,1)
            g[:,0,0]=-g[:,1,0]
            # Shared preference logit. Larger variant weighs decisive swings more.
            utility=delta+y[i,1,1]-y[i,0,1]
            g[:,1,5]=(sigmoid(t[:,1,5]-t[:,0,5])-.5-.5*np.sign(utility))*(abs(utility)+.1 if big else .5)
            g[:,0,5]=-g[:,1,5]
            g=g.reshape(-1,6)/len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(p,grad) in enumerate(zip(params,[z.T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00065 if big else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        pred=forward(cal.reshape(-1,60))[2].reshape(-1,2,6)
        residual=pred[:,:,0]-cy[:,:,0]
        print(seed,big,epoch+1,'paired mse',np.mean((residual[:,1]-residual[:,0])**2),'completion brier',np.mean((sigmoid(pred[:,:,3])-cy[:,:,3])**2),flush=True)
    name=('deepControl' if big else 'control')+str(seed)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[(cal[:75]*sd+mu).reshape(-1,60).tolist(),pred[:75].reshape(-1,6).tolist()])]:
        with (d/f'{name}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,net['parameters'],time.monotonic()-begin,flush=True)
for big in [False,True]:
    for seed in [67,173]:train(seed,big)
