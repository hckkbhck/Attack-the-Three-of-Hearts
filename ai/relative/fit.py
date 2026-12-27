"""Paired public action deltas. The trainer reads training samples only."""
import json,os,sys,time
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
d=Path(sys.argv[1])
a=[];y=[];weights=[]
for tag in ['fit19','more19']:
    for p in range(4):
        for (r,b,c),diff,win,first,close,old,new in json.loads((d/f'{tag}-{p}.samples').read_text()):
            if b[8]<=4 or b[2]:continue
            a.append(b+[c[i]-b[i] for i in range(30,43)])
            y.append([diff/4,win,int(new>=0)-int(old>=0),close,first])
            weights.append(1.5 if r==2 else 1.)
x=np.array(a);y=np.array(y);weights=np.array(weights)
assert x.shape==(len(y),56)
mu=x.mean(0);sd=x.std(0).clip(.25);x=(x-mu)/sd
print('pairs',len(y),'positive', (y>0).sum(0),'negative',(y<0).sum(0))
def train(seed):
    start=time.monotonic();rng=np.random.default_rng(seed)
    params=[rng.normal(size=(56,128))*.08,np.zeros(128),rng.normal(size=(128,96))*.07,np.zeros(96),rng.normal(size=(96,5))*.03,np.zeros(5)]
    w,b,v,c,u,e=params
    def forward(x):
        l=np.tanh(x@w+b);q=np.tanh(l@v+c)
        return l,q,q@u+e
    m=[p*0 for p in params];s=[p*0 for p in params];step=0
    for epoch in range(9):
        for i in np.array_split(rng.permutation(len(y)),len(y)//192):
            l,q,t=forward(x[i])
            g=np.clip(t-y[i],-1.5,1.5)*weights[i,None]/len(i)
            dq=(g@u.T)*(1-q*q);dl=(dq@v.T)*(1-l*l)
            step+=1
            for j,(param,grad) in enumerate(zip(params,[x[i].T@dl,dl.sum(0),l.T@dq,dq.sum(0),q.T@g,g.sum(0)])):
                m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad**2
                param-=.001*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*param)
        print(seed,epoch+1,'mse',np.mean((forward(x)[2]-y)**2,0),flush=True)
    net=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[p.tolist() for p in params],seed=seed,parameters=sum(p.size for p in params))
    for ext,obj in [('json',net),('verify',[a[:200],forward(x[:200])[2].tolist()])]:
        with (d/f'delta{seed}.{ext}').open('x') as f:json.dump(obj,f,separators=(',',':'))
    print('finished',seed,net['parameters'],time.monotonic()-start)
for seed in [821,907]:train(seed)
