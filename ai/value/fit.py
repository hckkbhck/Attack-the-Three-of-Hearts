"""Fit only on a focal seat's numeric features and its own paired reward."""
import sys
import json
import time
from pathlib import Path
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor

root = Path(sys.argv[1])
phase = sys.argv[2]
assert phase in ('pilot', 'scale', 'extend')
samples = []
for batch in (['scale','extend'] if phase=='extend' else [phase]):
    for part in range(4):
        samples.extend(json.loads((root / f'{batch}-{part}.samples').read_text()))
X = np.asarray([s[0] for s in samples], dtype=np.float32)
assert X.shape == (len(samples), 54 if phase == "pilot" else 68) and np.isfinite(X).all()
score, win, control, close = np.asarray([s[1:] for s in samples]).T
for name, reward in [('value', score+3*win), ('team', score+3*win+.45*control+.75*close)]:
    if phase=='extend' and name!='team':
        continue
    start = time.perf_counter()
    g = GradientBoostingRegressor(n_estimators=56 if phase=='pilot' else 96,
        learning_rate=.065, max_depth=3 if phase=='pilot' else 4,
        min_samples_leaf=70 if phase=='pilot' else 160, random_state=13)
    g.fit(X, reward)
    trees = []
    for est in g.estimators_[:, 0]:
        t = est.tree_
        tree = []
        for j in range(t.node_count):
            if t.children_left[j] == -1:
                tree.append([-1, float(t.value[j,0,0]*g.learning_rate)])
            else:
                tree.append([int(t.feature[j]),float(t.threshold[j]),
                    int(t.children_left[j]),int(t.children_right[j])])
        trees.append(tree)
    leaves = sum(n[0]<0 for t in trees for n in t)
    model = dict(bias=float(g.init_.constant_[0,0]), trees=trees, leaves=leaves,
                 thresholds=sum(map(len,trees))-leaves, features=X.shape[1], samples=len(samples))
    print(name,len(samples),'trees',len(trees),'nodes',sum(map(len,trees)),
          'leaves',leaves,'seconds',time.perf_counter()-start)
    with (root/f'{phase}-{name}.json').open('x') as f:
        json.dump(model,f,separators=(',',':'))
    # Export test vectors from training for the independent JS scorer.
    with (root/f'{phase}-{name}.verify').open('x') as f:
        json.dump([X[:100].tolist(),g.predict(X[:100]).tolist()],f)
