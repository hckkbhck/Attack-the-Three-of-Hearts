"""Paired training files only. No access to dealer logs or test partitions."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json,time,sys
from pathlib import Path
import numpy as np
d=Path(sys.argv[1])
load=lambda name:json.loads((d/name).read_text())
rows=[row for t in ['fit12','fit15'] for j in range(4) for row in load(f'{t}-{j}.samples')]
r=np.array([row[0][0] for row in rows])
x=np.array([row[0][1:] for row in rows])
score,win,first,relay=np.array([row[1:] for row in rows]).T
reward=score/3+1.5*win+.15*first+.5*relay
z=x[:,1,-8:]*2
def vote(prefix,kind,threshold):
    votes=[]
    for seed in [91,137]:
        net=load(f'{prefix}{kind}{seed}.json')
        w,b,v,c,u=map(np.asarray,net['arrays'])
        h=np.tanh(((x-net['mean'])/net['sd'])@w+b)
        out=np.tanh(h@v+c)@u
        votes.append((out[:,1]-out[:,0])[np.arange(len(r)),r]>threshold)
    return votes[0]&votes[1]
small=vote('small','value',.1)|vote('small','policy',.3)
big=vote('big','value',.1)&vote('big','policy',.3)
teacher=np.where(r==0,(z[:,0]>0)&small,(z[:,0]>.25)&(z[:,5]>z[:,6])&big)&(x[:,0,2]==0)
# Both actions are represented jointly. Omit all risk and rollout inputs.
raw=np.c_[x[:,0,:30],x[:,1,17:30]]
assert raw.shape==(len(r),43)
mu=raw.mean(0);sd=raw.std(0).clip(.3)
a=(raw-mu)/sd
y=np.c_[reward,teacher,reward*teacher,(reward>0)*1.+.5*(reward==0)]
weights=np.sqrt(len(r)/(3*np.bincount(r)[r])).clip(.5,2)
print('rows,roles,teacher',len(r),np.bincount(r),teacher.sum())
def train(seed,h,k,name):
    start=time.monotonic()
    rng=np.random.default_rng(seed)
    w=rng.normal(size=(43,h))*.08;b=np.zeros(h)
    v=rng.normal(size=(h,k))/np.sqrt(h);c=np.zeros(k)
    u=rng.normal(size=(k,4))*.04;e=np.array([0.,-2.,0.,0.])
    params=[w,b,v,c,u,e]
    m=[np.zeros_like(p) for p in params];s=[p.copy() for p in m]
    def forward(batch):
        l=np.tanh(batch@w+b)
        q=np.tanh(l@v+c)
        return l,q,q@u+e
    step=0
    for epoch in range(10):
        for i in np.array_split(rng.permutation(len(r)),len(r)//192):
            l,q,t=forward(a[i])
            g=np.clip(t-y[i],-1,1)
            g[:,[1,3]]=1/(1+np.exp(-t[:,[1,3]]))-y[i][:,[1,3]]
            g[:,2]*=2
            g*=weights[i,None]/len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            grads=[a[i].T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)]
            step+=1
            for j,(p,grad) in enumerate(zip(params,grads)):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                p-=(.00065 if h>100 else .002)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*p)
        t=forward(a)[2]
        print(name,epoch+1,'train mse value,gate',np.mean((t-y)**2,0)[[0,2]],flush=True)
    net=dict(seed=seed,mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[raw[:100].tolist(),t[:100].tolist()])]:
        with (d/f'{name}{seed}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',name,seed,net['parameters'],time.monotonic()-start,flush=True)
for name,h,k in [('lite',64,32),('max',384,320)]:
    for seed in [211,317]:train(seed,h,k,name)
