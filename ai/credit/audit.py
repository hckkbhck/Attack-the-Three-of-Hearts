"""Postgame public-identity, teammate and terminal-label checks. Never sent to players."""
from pathlib import Path
from collections import Counter,defaultdict
import gzip,json,sys
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    stats=defaultdict(Counter)
    deals=list(map(json.loads,(d/f'{tag}.private').read_text().splitlines()))
    dealers=[row[0] for row in deals]
    for p in range(4):
        root=d/f'{tag}-{p}'
        read=lambda ext:json.loads(root.with_suffix('.'+ext).read_text())
        with gzip.open(root.with_suffix('.gz'),'rt') as f:logs={(i,s):log for i,s,log in map(json.loads,f)}
        seen=Counter()
        for (i,seat,pool),((r,a,b),diff,win,first,close,old,new,own,mates) in zip(read('links'),read('samples'),strict=True):
            seen[i]+=1
            x,y=logs[i,'explore'],logs[i,'branch'+str(seen[i])]
            j=next(j for j,(u,v) in enumerate(zip(x,y)) if u!=v)
            assert x[j][:2]==y[j][:2] and x[j][0]==seat and a[:30]==b[:30]
            heart=next(s for s,_,ids in x[:j] if 14 in ids)
            diamond=next(s for s,take in enumerate(deals[i][1]) if take==40)
            diamond=(diamond+dealers[i])%5
            assert heart!=diamond and (seat in [heart,diamond])==bool(r)
            team={s for s in range(5) if s!=seat and (s in [heart,diamond])==bool(r)}
            if a[0]:assert next(s for s,_,ids in reversed(x[:j]) if ids) in team
            def finishes(log):
                left=[10 if (s-dealers[i])%5==4 else 11 for s in range(5)]
                for s,_,ids in log:left[s]-=len(ids)
                return int(left[seat]==0),sum(left[s]==0 for s in team)
            one,two=finishes(x);three,four=finishes(y)
            assert (three-one,four-two)==(own,mates) and new-old==diff and win==int(new>0)-int(old>0)
            for key in ['all','role'+str(r),'reply' if a[0] else 'lead']:
                stats[key].update(n=1,score=diff,wins=win,own=own,mates=mates,conflict=int(own*mates<0),mateUpScoreDown=int(mates>0 and diff<0))
    print(tag,{k:dict(v) for k,v in stats.items()})
