"""Postgame factorial contrasts on the same deals. Exclude protected solo games."""
from pathlib import Path
from collections import Counter
from statistics import mean,stdev
import gzip,json,sys
d=Path(sys.argv[1])
def ci(a):
    m=mean(a);h=1.96*stdev(a)/len(a)**.5
    return [round(v,5) for v in (m,m-h,m+h)]
for tag in sys.argv[2:]:
    dealers=[json.loads(line)[0] for line in (d/f'{tag}.private').read_text().splitlines()]
    for red,base in enumerate(['normal/rollJoint','red/rollPolicy']):
        prefix=base.split('/')[0]+'/rollCredit'
        specs=[base]+[prefix+k for k in ['Single','Rest','Joint']]
        stats=Counter();effects=[]
        for p in range(4):
            root=d/f'{tag}-{p}'
            with gzip.open(root.with_suffix('.gz'),'rt') as f:
                logs={(i,s):a for i,s,a in map(json.loads,f) if s in specs}
            rows={(r['index'],r['spec']):r for r in json.loads(root.with_suffix('.rows').read_text())}
            for i,s in rows:
                if s!=base:continue
                sides=rows[i,s]['red']
                team=[j for j,v in enumerate(sides) if v==red]
                focus=team[(i//16)%len(team)]
                old=logs[i,s];values=[]
                for name in specs:
                    row=rows[i,name];log=logs[i,name]
                    changed={j for j,m in enumerate(row['metrics']) if m.get('keepChanged')}
                    assert changed<=set(team) and bool(changed)==(log!=old)
                    if name==specs[1]:assert changed<={focus}
                    if name==specs[2]:assert focus not in changed
                    if sum(sides)==1:assert not changed
                    total=sum(row['scores'][j] for j in team)
                    left=[10 if (j-dealers[i])%5==4 else 11 for j in range(5)]
                    for j,_,ids in log:left[j]-=len(ids)
                    values.append([total,int(total>0),sum(left[j]==0 for j in team)])
                    if changed:
                        k=next(k for k,(a,b) in enumerate(zip(old,log)) if a!=b)
                        assert old[k][0] in changed and any(14 in ids for _,_,ids in old[:k])
                        if name==specs[3]:
                            stats.update(diverged=1,multi=int(len(changed)>1),exitDelta=values[-1][2]-values[0][2])
                if sum(sides)>1:
                    effects.append([a-b-c+e for a,b,c,e in zip(*values)])
        print(tag,base,len(effects),dict(stats),'joint minus both partial effects: score, win, exits',list(map(ci,zip(*effects))))
