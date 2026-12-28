"""Offline paired shape, residual histogram and terminal reward audit."""
from pathlib import Path
from collections import Counter,defaultdict
import gzip,json,sys,hashlib
d=Path(sys.argv[1]);seen=set()
for root in [sys.argv[1],*sys.argv[3:]]:
    for p in sorted(Path(root).glob('*.private')):
        for line in p.read_bytes().splitlines():
            start,cards=json.loads(line)
            assert sorted(cards)==list(range(54))
            k=tuple(tuple(sorted(cards[(i-start)%5::5])) for i in range(5))
            assert k not in seen
            seen.add(k)
print('unique seat partitions',len(seen))
for tag in sys.argv[2].split(","):
    stats=defaultdict(Counter)
    deals=list(map(json.loads,(d/f'{tag}.private').read_text().splitlines()))
    for p in range(4):
        root=d/f'{tag}-{p}'
        read=lambda ext:json.loads(root.with_suffix('.'+ext).read_text())
        logs=defaultdict(dict)
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            for i,s,log in map(json.loads,f):logs[i][s]=log
        links=read('links')
        assert len({x[0] for x in links})==len(links)==sum('branch' in v for v in logs.values())
        for (i,seat,pool),((r,a,b),diff,win,first,close,old,new,f,g) in zip(links,read('samples'),strict=True):
            l,h=logs[i]['explore'],logs[i]['branch']
            pos=next(j for j,(u,v) in enumerate(zip(l,h)) if u!=v)
            assert l[pos][:2]==h[pos][:2] and l[pos][0]==seat
            assert len(l[pos][2])==a[30]==b[30]==len(h[pos][2]) and a[31]!=b[31]
            assert a[:30]==b[:30] and sum(a[43:])==sum(b[43:])==a[39]
            assert diff==new-old and win==int(new>0)-int(old>0)
            dealer,deck=deals[i]
            hands=[set(deck[(j-dealer)%5::5]) for j in range(5)]
            red=[bool(cards&{14,40}) for cards in hands]
            for j,_,ids in l[:pos]:hands[j].difference_update(ids)
            rank=lambda x:x%13+2 if x<52 else x-36
            counts=Counter(map(rank,hands[seat]))
            assert a[30]==1 and (a[4] or a[32] or r==2) and a[31]!=b[31]
            for log,vec,flag in [(l,a,f),(h,b,g)]:
                card=log[pos][2][0]
                multiplicity=counts[16]+counts[17] if card>=52 else counts[rank(card)]
                assert card in hands[seat] and multiplicity==1+vec[32]
                assert vec[43:]==[counts[j]-int(rank(card)==j) for j in range(1,18)]
                left=list(map(len,hands));danger=0
                for j,roundId,ids in log[pos+1:]:
                    if roundId!=log[pos][1]:break
                    left[j]-=len(ids)
                    if ids and not left[j] and red[j]!=red[seat]:danger=1
                assert danger==flag
            for key in ['all','role'+str(r),'pool'+str(pool),'follow' if a[0] else 'lead',
                        'pair' if a[33] else 'single','threat' if a[4] else 'quiet',
                        'save' if a[32]>b[32] else 'split' if a[32]<b[32] else 'same']:
                stats[key].update(n=1,points=diff,wins=win,closed=close,danger=g-f,loss=int(new<0)-int(old<0))
    for key,c in sorted(stats.items()):print(tag,key,dict(c))
