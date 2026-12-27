"""Incremental paired learning. Only training feature files are read."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import json,sys,time
import numpy as np
from pathlib import Path
root=Path(sys.argv[1])
def read(tag):
    rows=[]
    for i in range(4):
        rows.extend(json.loads((root/f'{tag}-{i}.samples').read_bytes()))
    x=np.array([a[0][1:] for a in rows])
    if tag=='fit8': x=np.pad(x,((0,0),(0,0),(0,8)))
    r=np.array([a[0][0] for a in rows])
    y=np.array([a[1:] for a in rows])
    assert x.shape==(len(rows),2,42) and np.isfinite(x).all()
    return x,r,y
early='--early' in sys.argv
large='--large' in sys.argv
h1,h2=(256,224) if large else (128,96)
sets=[None if early else read('fit8'),read('fit9')]
if large and not early: sets[1]=tuple(np.concatenate(t) for t in zip(sets[1],read('more9')))
if early:
    h1,h2=(320,288) if large else (128,96)
    sets=[sets[1],read('fit12')]
mu=np.vstack([a[0] for a in sets]).mean((0,1))
sd=np.vstack([a[0] for a in sets]).std((0,1)).clip(.3)
def train(seed,objective):
    begin=time.perf_counter()
    rng=np.random.default_rng(seed)
    w=rng.normal(size=(42,h1))*.075
    b=np.zeros(h1)
    v=rng.normal(size=(h1,h2))*.06
    c=np.zeros(h2)
    u=rng.normal(size=(h2,3))*.045
    params=[w,b,v,c,u]
    m=[np.zeros_like(p) for p in params]
    s=[np.zeros_like(p) for p in params]
    step=0
    for stage,(raw,r,y) in enumerate(sets):
        z=(raw-mu)/sd
        score,win,first,relay=y.T
        reward=score/3+1.5*win+.15*first+.5*relay
        weights=np.sqrt(len(r)/(3*np.bincount(r)[r])).clip(.5,3)
        def forward(ids):
            h=np.tanh(z[ids]@w+b)
            l=np.tanh(h@v+c)
            diff=l[:,1]-l[:,0]
            return h,l,diff,(diff*u.T[r[ids]]).sum(1)
        for epoch in range(5 if not stage else 8):
            for ids in np.array_split(rng.permutation(len(r)),max(1,len(r)//128)):
                h,l,d,t=forward(ids)
                if not stage and epoch<2:
                    g=1/(1+np.exp(-t))-.15
                elif objective=='value':
                    g=np.clip(t-reward[ids],-1,1)
                else:
                    p=1/(1+np.exp(-t))
                    g=-reward[ids]*p*(1-p)+.09*(p-.22)
                dy=(g*weights[ids]/len(ids))[:,None]*np.eye(3)[r[ids]]
                dl=(dy@u.T)[:,None,:]*np.array([-1,1])[None,:,None]*(1-l*l)
                dh=(dl@v.T)*(1-h*h)
                grads=[z[ids].reshape(-1,42).T@dh.reshape(-1,h1),dh.sum((0,1)),
                       h.reshape(-1,h1).T@dl.reshape(-1,h2),dl.sum((0,1)),d.T@dy]
                step+=1
                for j,(a,grad) in enumerate(zip(params,grads)):
                    m[j]=.9*m[j]+.1*grad
                    s[j]=.999*s[j]+.001*grad**2
                    a-=(.0007 if large else .0015)*(m[j]/(1-.9**step)/(np.sqrt(s[j]/(1-.999**step))+1e-8)+.005*a)
            t=forward(np.arange(len(r)))[3]
            print(seed,objective,stage,epoch+1,'train reward',float(np.mean(reward/(1+np.exp(-t)))),'positive',float(np.mean(t>0)),flush=True)
        name=(('big' if large else 'small') if early else ('wide' if large else ''))+f'{objective}{seed}'+('' if stage else '-warm')
        checkpoint=dict(mean=mu.tolist(),sd=sd.tolist(),arrays=[a.tolist() for a in params],seed=seed,objective=objective,parameters=sum(a.size for a in params))
        with (root/(name+'.json')).open('x') as f:json.dump(checkpoint,f,separators=(',',':'))
        if stage:
            with (root/(name+'.verify')).open('x') as f:
                json.dump([raw[:200].tolist(),r[:200].tolist(),t[:200].tolist()],f)
    print('finished',name,checkpoint['parameters'],time.perf_counter()-begin,flush=True)
for seed in [91,137]:
    for objective in ['value','policy']:train(seed,objective)
