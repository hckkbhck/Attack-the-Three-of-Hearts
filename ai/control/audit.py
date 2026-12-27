"""Postgame check of the one-fork constraint, action polarity and next-lead labels."""
from pathlib import Path
from collections import Counter,defaultdict
import gzip,json,sys,hashlib
d=Path(sys.argv[1]);seen=set()
for root in sys.argv[1:]:
    for p in sorted(Path(root).glob('*.private')):
        for line in p.read_bytes().splitlines():
            start,cards=json.loads(line)
            assert sorted(cards)==list(range(54))
            k=tuple(tuple(sorted(cards[(i-start)%5::5])) for i in range(5))
            assert k not in seen
            seen.add(k)
print('unique seat partitions',len(seen))
for tag in ('fit25','late25','cal25'):
    total=0;stats=defaultdict(Counter)
    for p in range(4):
        root=d/f'{tag}-{p}'
        read=lambda ext:json.loads(root.with_suffix('.'+ext).read_text())
        total+=read('stats.json')['simulated']
        logs=defaultdict(dict)
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            for line in f:
                i,s,log=json.loads(line)
                assert s not in logs[i]
                logs[i][s]=log
        links=read('links')
        assert len({x[0] for x in links})==len(links)==sum('branch' in v for v in logs.values())
        for (i,seat,pool),((r,a,b),diff,win,first,close,old,new,prev,nxt) in zip(links,read('samples'),strict=True):
            l,h=logs[i]['explore'],logs[i]['branch']
            pos=next(j for j,(u,v) in enumerate(zip(l,h)) if u!=v)
            assert l[pos][:2]==h[pos][:2] and l[pos][0]==seat
            assert len(l[pos][2])==a[30] and len(h[pos][2])==b[30]
            assert bool(a[30])!=bool(b[30]) and bool(a[30])==bool(a[0])
            def lead(log):
                return next((int(s==seat) for s,t,ids in log[pos+1:] if t!=log[pos][1]),-1)
            assert (prev,nxt)==(lead(l),lead(h))
            assert diff==new-old and win==int(new>0)-int(old>0)
            s=stats['play-pass' if a[0] else 'pass-play']
            s.update(dict(n=1,points=diff,wins=win,relay=close,lead0=int(prev==1),lead1=int(nxt==1),
                noNext0=int(prev==-1),noNext1=int(nxt==-1),winDraw=int(old>0 and new==0),
                drawLoss=int(old==0 and new<0),lossDraw=int(old<0 and new==0),drawWin=int(old==0 and new>0)))
    print(tag,'internal steps',total)
    for k,v in stats.items():print(k,dict(v))
