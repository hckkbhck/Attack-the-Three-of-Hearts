"""Account for actual exits after the first deviation, not proxy handoff counts."""
import json,gzip,sys
from pathlib import Path
from collections import Counter,defaultdict
d=Path(sys.argv[1])
for tag in sys.argv[2:]:
    deals=list(map(json.loads,(d/f'{tag}.private').read_text().splitlines()))
    stats=defaultdict(Counter)
    for p in range(4):
        root=d/f'{tag}-{p}'
        with gzip.open(root.with_suffix('.gz'),'rt') as f:
            logs={(i,s):log for i,s,log in map(json.loads,f)}
        rows={(r['index'],r['spec']):r for r in json.loads(root.with_suffix('.rows').read_text())}
        for (i,s),row in rows.items():
            if not s.endswith('CreditJoint'):continue
            red=s.startswith('red/')
            base='red/rollPolicy' if red else 'normal/rollJoint'
            a,b=logs[i,base],logs[i,s]
            if a==b:continue
            k=next(k for k,(u,v) in enumerate(zip(a,b)) if u!=v)
            actor=a[k][0];team=[j for j,r in enumerate(row['red']) if r==red]
            assert actor in team
            def final(log):
                left=[10 if (j-deals[i][0])%5==4 else 11 for j in range(5)]
                for j,_,ids in log:left[j]-=len(ids)
                return int(left[actor]==0),sum(left[j]==0 for j in team if j!=actor)
            x,y=final(a);u,v=final(b)
            old,new=[sum(rows[i,t]['scores'][j] for j in team) for t in (base,s)]
            kind='pass-to-play' if not a[k][2] else 'play-to-pass' if not b[k][2] else 'play-to-play'
            keys=['all',kind]
            if kind=='pass-to-play':
                holder=next(j for j,_,ids in reversed(a[:k]) if ids)
                assert holder in team and holder!=actor
                count=(10 if (holder-deals[i][0])%5==4 else 11)-sum(len(ids) for j,_,ids in a[:k] if j==holder)
                keys.append('holderOut' if count==0 else 'holderShort' if count<=2 else 'holderLong')
            for key in keys:
                stats[s,key].update(n=1,selfExit=u-x,otherExits=v-y,points=new-old,wins=int(new>0)-int(old>0),
                    mateGainScoreLoss=int(v>y and new<old),mateLossScoreGain=int(v<y and new>old))
    for key,c in sorted(stats.items()):print(tag,*key,dict(c))
