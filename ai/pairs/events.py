"""Offline referee check of seat, teammate and next-lead events. No player imports."""
import gzip,json,sys
from collections import Counter,defaultdict
from pathlib import Path
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    dealers=[json.loads(line)[0] for line in (d/f'{tag}.private').read_text().splitlines()]
    tally=defaultdict(Counter)
    for p in range(4):
        root=d/f'{tag}-{p}'
        rows={(r['index'],r['spec']):r for r in json.loads(root.with_suffix('.rows').read_text())}
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            paths={(i,s):log for i,s,log in map(json.loads,f)}
        for (i,s),row in rows.items():
            if 'rollKeep' not in s and 'rollRescue' not in s:continue
            red=s.startswith('red/')
            ref='red/rollPolicy' if red else 'normal/rollJoint'
            old,new=paths[i,ref],paths[i,s]
            changes=sum(m.get('keepChanged',0) for m in row['metrics'])
            assert bool(changes)==(old!=new)
            if not changes:continue
            k=next(j for j,(a,b) in enumerate(zip(old,new)) if a!=b)
            seat,r,cards=old[k]
            assert new[k][:2]==[seat,r] and row['red'][seat]==red and len(cards)==len(new[k][2])==1
            counts=[10 if (j-dealers[i])%5==4 else 11 for j in range(5)]
            for j,_,ids in old[:k]:counts[j]-=len(ids)
            def danger(path):
                left=counts.copy()
                for j,t,ids in path[k+1:]:
                    if t!=r:break
                    left[j]-=len(ids)
                    if ids and not left[j] and row['red'][j]!=red:return 1
                return 0
            def score(spec):
                return sum(v for j,v in enumerate(rows[i,spec]['scores']) if row['red'][j]==red)
            x,y=score(ref),score(s)
            short=any(0<n<=2 and row['red'][j]!=red for j,n in enumerate(counts))
            for key in ['all','short' if short else 'other','lead' if not k or old[k-1][1]!=r else 'follow',
                        'solo' if sum(row['red'])==1 else 'duo','pool'+str(row['pool'])]:
                tally[s+' '+key].update(n=1,changes=changes,multi=int(changes>1),old=danger(old),new=danger(new),
                  wins=int(y>0)-int(x>0),points=y-x,heavy=int(y<=-4)-int(x<=-4))
    for key,c in sorted(tally.items()):print(tag,key,dict(c))
