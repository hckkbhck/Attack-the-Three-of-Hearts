"""Paired public actions only. No join to the referee links or deck files."""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from pathlib import Path
from collections import Counter
import numpy as np,json,sys,time
start=time.perf_counter()
root=Path(sys.argv[1])
stage=sys.argv[2]
assert stage in ('fit8','more8')
def read(t):
    return [x for i in range(4) for x in json.loads((root/f'{t}-{i}.samples').read_text())]
rows=read(stage)
if stage=='more8': rows+=read('fit8')
rng=np.random.default_rng(823)
a=np.array([x[0][1:] for x in rows])
r=np.array([x[0][0] for x in rows])
assert a.shape==(len(rows),2,34) and np.isfinite(a).all()
score,win,first,closed=np.array([x[1:] for x in rows]).T
reward=score/3+1.5*win+.2*first+.4*closed
flags=a[:,0,:6]
groups=[(k,*f) for k,f in zip(r,flags)]
freq=Counter(groups)
exact=[x.tobytes() for x in a]
reps=Counter(exact)
weight=np.array([(1+f[0]+.35*f[1]+.6*f[2]+f[3]+.4*f[4])/np.sqrt(freq[g]*reps[e])
                 for e,g,f in zip(exact,groups,flags)])
weight=np.minimum(weight/weight.mean(),5)
width=32 if stage=='fit8' else 64
mu=a.mean((0,1));sd=a.std((0,1)).clip(.2)
z=(a-mu)/sd
w=rng.normal(size=(34,width))*.09
b=np.zeros(width);v=rng.normal(size=(width,3))*.12
params=[w,b,v]
mom=[np.zeros_like(p) for p in params];sq=[p.copy() for p in mom]
def forward(ids):
    h=np.tanh(z[ids]@w+b)
    delta=h[:,1]-h[:,0]
    t=(delta*v.T[r[ids]]).sum(1)
    return h,delta,t,1/(1+np.exp(-t.clip(-40,40)))
def save(name):
    out=dict(mean=mu.tolist(),sd=sd.tolist(),w=w.tolist(),bias=b.tolist(),v=v.tolist(),out=[0]*3,
             margin=.2,parameters=sum(p.size for p in params),examples=len(rows))
    with (root/(name+'.json')).open('x') as f: json.dump(out,f,separators=(',',':'))
    ids=np.arange(min(200,len(rows)))
    with (root/(name+'.verify')).open('x') as f:
        json.dump([[x[0] for x in rows[:len(ids)]],forward(ids)[2].tolist()],f)
step=0
name='netA' if stage=='fit8' else 'netB'
print('samples,roles,flags,unique',len(rows),np.bincount(r),flags.sum(0),len(reps))
for epoch in range(18):
    for ids in np.array_split(rng.permutation(len(rows)),max(1,len(rows)//128)):
        step+=1
        h,d,t,p=forward(ids)
        # Pairwise distillation, then exact two-action expected reward gradient.
        grad=p-.12 if epoch<4 else -reward[ids]*p*(1-p)+.035*(p-.12)
        grad=grad*weight[ids]/len(ids)
        out=grad[:,None]*np.eye(3)[r[ids]]
        dh=(out@v.T)[:,None,:]*np.array([-1,1])[None,:,None]*(1-h*h)
        grads=[z[ids].reshape(-1,34).T@dh.reshape(-1,width),dh.sum((0,1)),d.T@out]
        for j,(x,g) in enumerate(zip(params,grads)):
            mom[j]=.9*mom[j]+.1*g
            sq[j]=.999*sq[j]+.001*g*g
            x-=.004*(mom[j]/(1-.9**step)/(np.sqrt(sq[j]/(1-.999**step))+1e-8)+.002*x)
    _,_,t,p=forward(np.arange(len(rows)))
    print(epoch+1,'teacher_match',np.mean(t<0),'train_expected_delta',np.mean(p*reward),'switch',np.mean(t>.2))
    if epoch==3: save(name+'Teacher')
save(name)
print('params',sum(p.size for p in params),'seconds',time.perf_counter()-start)
