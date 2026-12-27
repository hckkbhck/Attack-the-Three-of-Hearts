"""Histogram trees on public decision features and paired focal rewards only."""
import os
os.environ['OMP_NUM_THREADS']='2'
os.environ['OPENBLAS_NUM_THREADS']='1'
from pathlib import Path
import json
import sys
import time
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

root = Path(sys.argv[1])
stage = sys.argv[2]
assert stage in ('wave1','wave2','guard1','guard2','learn6','scale6','redPilot','redMore')
red=stage.startswith('red')
squad=stage in ('learn6','scale6')
guard=stage.startswith('guard')
first='redPilot' if red else 'learn6' if squad else 'guard1' if guard else 'wave1'
samples = []
for batch in ([first] if stage==first else [first,stage]):
    for i in range(4):
        samples.extend(json.loads((root/f'{batch}-{i}.samples').read_text()))
X=np.array([a[0] for a in samples],dtype=np.float32)
assert X.shape==(len(samples),56 if red else 37 if squad else 61 if guard else 96) and np.isfinite(X).all()
score,win,retained,finish=np.array([a[1:] for a in samples]).T
y=score+3*win+.45*retained+.75*finish
configs=[('compact',4,16,80),('wide',8,52,180)]
if guard:
    print('public solo examples',int(X[:,0].sum()),flush=True)
    configs=[('block',7,40,140),('team',7,40,140)] if stage==first else [
        ('block',7,40,140),('deep',10,106,300),('balance',10,106,300),('team',10,106,300)]
if squad:
    configs=[('F',3,8,50),('G',6,36,100)] if stage==first else [('F2',5,24,90),('G2',8,56,150)]
if red:
    configs=[('R',6,30,110)] if stage==first else [('R2',8,60,170)]
    y=score+3*win+.8*retained+.4*finish  # red team total, win, first exit, immediate handoff finish
for name,depth,leaves,n in configs:
    if squad:
        y=score+2*win+.10*retained+.60*finish
    if guard:
        y=score+2*win+.45*finish+(.25 if name=='team' else .09 if name=='balance' else 0)*retained
    t=time.perf_counter()
    model=HistGradientBoostingRegressor(max_iter=n,max_depth=depth,max_leaf_nodes=leaves,
        min_samples_leaf=35 if red else 22 if squad else 40 if guard else 55 if stage=='wave1' else 125,learning_rate=.055,
        l2_regularization=15,early_stopping=False,random_state=41).fit(X,y,sample_weight=(1+2*X[:,0]) if guard else None)
    trees=[]
    for entry in model._predictors:
        tree=[]
        for node in entry[0].nodes:
            if node['is_leaf']:
                tree.append([-1,float(node['value'])])
            else:
                tree.append([int(node['feature_idx']),float(node['num_threshold']),
                             int(node['left']),int(node['right'])])
        trees.append(tree)
    total=sum(map(len,trees))
    out=dict(trees=trees,bias=float(model._baseline_prediction[0,0]),
             numericParameters=total+1,features=X.shape[1],examples=len(X))
    key=name if squad or red else f'{stage}-{name}'
    print(key,len(X),total+1,time.perf_counter()-t,flush=True)
    with (root/(key+'.json')).open('x') as f:
        json.dump(out,f,separators=(',',':'))
    with (root/(key+'.verify')).open('x') as f:
        json.dump([X[:200].tolist(),model.predict(X[:200]).tolist()],f)
