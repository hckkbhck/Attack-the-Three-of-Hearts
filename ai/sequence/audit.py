"""Referee only. Validate each nested trajectory against its actual parent."""
from pathlib import Path
from collections import Counter,defaultdict
import gzip,json,sys
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    stats=defaultdict(Counter);examples=[]
    for p in range(4):
        root=d/f'{tag}-{p}'
        read=lambda ext:json.loads(root.with_suffix('.'+ext).read_text())
        logs=defaultdict(dict)
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            for i,s,log in map(json.loads,f):
                k=0 if s=='explore' else int(s[-1])
                assert k not in logs[i]
                logs[i][k]=log
        prev={};fork={}
        for (i,seat,pool),((r,a,b),diff,win,first,close,old,new,f,g) in zip(read('links'),read('samples'),strict=True):
            k=prev.get(i,(0,old))[0]+1
            assert k<=3 and prev.get(i,(0,old))[1]==old and r in [0,1]
            x,y=logs[i][k-1],logs[i][k]
            j=next(j for j,(u,v) in enumerate(zip(x,y)) if u!=v)
            assert j>fork.get(i,-1) and x[j][:2]==y[j][:2] and x[j][0]==seat
            assert a[30]==len(x[j][2]) and b[30]==len(y[j][2]) and a[:30]==b[:30]
            assert old+diff==new and win==int(new>0)-int(old>0)
            prev[i]=k,new;fork[i]=j
            stats[k].update(n=1,points=diff,wins=win,relay=close,danger=g-f)
            if f>g and diff<0:examples.append([i,k,seat,j,old,new])
        assert all(len(v)==prev.get(i,(0,))[0]+1 for i,v in logs.items())
    print(tag,{k:dict(v) for k,v in stats.items()},'exit averted but lower score',len(examples),examples[:4])
